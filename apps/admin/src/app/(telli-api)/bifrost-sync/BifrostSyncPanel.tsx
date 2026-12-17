'use client';

import { Alert, AlertDescription } from '@ui/components/alert';
import { ConfirmAlertDialog } from '@ui/components/alert-dialog';
import { Button } from '@ui/components/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@ui/components/card';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';

import type { BifrostSyncConfirmation, BifrostSyncStatus } from '@/services/bifrost-sync-service';

import { startBifrostSyncAction } from './actions';

const text = {
  title: 'Bifrost-Synchronisierung',
  description: 'Ein Sync kann Bifrost-Pods neu starten und laufende Anfragen unterbrechen.',
  start: 'Mit Bifrost synchronisieren',
  refresh: 'Status aktualisieren',
  cancel: 'Abbrechen',
  status: {
    label: { phase: 'Status:', configuration: 'Sync-Stand:', lastRun: 'Letzter Lauf:' },
    unavailable: 'Nicht verfügbar',
    configuration: {
      unknown: 'Unbekannt',
      synced: 'Mit Bifrost synchronisiert',
      'needs-sync': 'Bifrost-Synchronisierung erforderlich',
    },
    phase: {
      idle: 'Bereit',
      syncing: 'Konfiguration wird übertragen',
      restarting: 'Bifrost wird neu gestartet',
      failed: 'Synchronisierung fehlgeschlagen',
    },
    lastRun: {
      ok: 'Erfolgreich',
      failed: 'Fehlgeschlagen',
    },
    partialFailure: 'Ein Teil der Änderungen kann bereits in Bifrost angekommen sein.',
    restartWarning:
      'Bifrost wurde nicht vollständig neu gestartet. Vor dem nächsten Sync muss Bifrost manuell neu gestartet werden.',
    failedStep: {
      provider: 'Provider aktualisieren fehlgeschlagen',
      'delete-stale': 'Nicht mehr konfigurierte Provider löschen fehlgeschlagen',
      'virtual-keys': 'Virtuelle Keys aktualisieren fehlgeschlagen',
    },
  },
  startResult: {
    started: 'Synchronisierung gestartet.',
    unchanged: 'Keine Änderungen übertragen.',
    conflict:
      'Ein Sync läuft bereits oder Bifrost ist noch nicht bereit. Bitte versuche es später erneut.',
    invalid:
      'Die Konfiguration wurde vom Sync-Dienst abgelehnt. Bitte prüfe die Provider und Keys.',
    unavailable: 'Der Sync-Dienst ist gerade nicht verfügbar.',
    unknown:
      'Es ist unklar, ob die Synchronisierung gestartet wurde. Prüfe den Status vor einem erneuten Versuch.',
  },
  confirmation: {
    'confirm-empty': {
      title: 'Alle Provider in Bifrost löschen?',
      description:
        'Die Soll-Konfiguration enthält keine Provider. Dieser Sync löscht alle Provider in Bifrost.',
      confirmLabel: 'Alle Provider löschen',
      confirmVariant: 'destructive',
    },
    'confirm-restart': {
      title: 'Bifrost-Neustart bestätigen',
      description:
        'Bifrost wurde nicht vollständig neu gestartet. Vor dem nächsten Sync muss Bifrost manuell neu gestartet werden.',
      confirmLabel: 'Neustart und Rollout abgeschlossen',
      confirmVariant: 'default',
    },
  },
} as const;

const isRunning = (status: BifrostSyncStatus | null) =>
  status?.phase === 'syncing' || status?.phase === 'restarting';

type PendingConfirmation = {
  kind: 'confirm-empty' | 'confirm-restart';
  flags: BifrostSyncConfirmation;
};

export function BifrostSyncPanel({ status }: { status: BifrostSyncStatus | null }) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [pending, setPending] = useState(false);
  const [startResult, setStartResult] = useState<keyof typeof text.startResult>();
  const [confirmation, setConfirmation] = useState<PendingConfirmation>();

  const running = isRunning(status);
  const showStartResult =
    startResult && (startResult !== 'started' || !status || running || refreshing);
  useEffect(() => {
    if (!running || refreshing) return;
    const timer = setTimeout(() => startRefresh(() => router.refresh()), 4_000);
    return () => clearTimeout(timer);
  }, [refreshing, router, running]);

  function refreshStatus() {
    startRefresh(() => router.refresh());
  }

  async function startSync(flags: BifrostSyncConfirmation = {}) {
    setPending(true);
    setStartResult(undefined);
    setConfirmation(undefined);
    try {
      const result = await startBifrostSyncAction(flags).catch(() => null);
      const outcome = result?.success ? result.value : { kind: 'unknown' as const };
      if (outcome.kind === 'confirm-empty') {
        setConfirmation({ kind: outcome.kind, flags: { ...flags, emptyProviders: true } });
      } else if (outcome.kind === 'confirm-restart') {
        setConfirmation({
          kind: outcome.kind,
          flags: { ...flags, restartedAfterRunId: outcome.runId },
        });
      } else {
        setStartResult(outcome.kind);
        refreshStatus();
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h1>{text.title}</h1>
        </CardTitle>
        <CardDescription>{text.description}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <SyncStatus status={status} />
        {showStartResult && <p role="status">{text.startResult[startResult]}</p>}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            disabled={!status || running || pending || refreshing || !!confirmation}
            onClick={() => void startSync()}
          >
            {text.start}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={running || pending || refreshing || !!confirmation}
            onClick={refreshStatus}
          >
            {text.refresh}
          </Button>
        </div>
      </CardContent>
      {confirmation && (
        <ConfirmAlertDialog
          {...text.confirmation[confirmation.kind]}
          open
          onOpenChange={(open) => !open && setConfirmation(undefined)}
          cancelLabel={text.cancel}
          onConfirm={() => startSync(confirmation.flags)}
        />
      )}
    </Card>
  );
}

function SyncStatus({ status }: { status: BifrostSyncStatus | null }) {
  const lastRun = status?.lastRun;
  return (
    <>
      <div role="status" className="flex flex-col gap-1">
        <p>
          <strong>{text.status.label.phase}</strong>{' '}
          {status ? text.status.phase[status.phase] : text.status.unavailable}
        </p>
        {status && !isRunning(status) && (
          <p>
            <strong>{text.status.label.configuration}</strong>{' '}
            {text.status.configuration[status.configuration]}
          </p>
        )}
        {lastRun && (
          <p>
            <strong>{text.status.label.lastRun}</strong> {text.status.lastRun[lastRun.result]}
          </p>
        )}
      </div>
      {lastRun?.result === 'failed' && (
        <div>
          <p>{text.status.partialFailure}</p>
          {lastRun.errors.length > 0 && (
            <ul className="list-disc pl-5">
              {lastRun.errors.map(({ provider, step }) => (
                <li key={`${provider}:${step}`}>
                  {provider !== '*' && `${provider}: `}
                  {text.status.failedStep[step]}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {status?.rolloutFailureRunId && (
        <Alert variant="warning">
          <AlertDescription>{text.status.restartWarning}</AlertDescription>
        </Alert>
      )}
    </>
  );
}
