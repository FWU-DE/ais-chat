'use client';

import { Alert, AlertDescription } from '@ui/components/alert';
import { ConfirmAlertDialog } from '@ui/components/alert-dialog';
import { Button } from '@ui/components/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@ui/components/card';
import { useEffect, useState } from 'react';

import type { BifrostSyncConfirmation, BifrostSyncStatus } from '@/services/bifrost-sync-service';

import { getBifrostSyncStatusAction, startBifrostSyncAction } from './actions';

const text = {
  title: 'Bifrost-Synchronisierung',
  description: 'Ein Sync kann Bifrost-Pods neu starten und laufende Anfragen unterbrechen.',
  start: 'Mit Bifrost synchronisieren',
  refresh: 'Status aktualisieren',
  cancel: 'Abbrechen',
  status: {
    loading: 'Status wird geladen …',
    unavailable: 'Der Sync-Status konnte nicht geladen werden.',
    unknown: 'Sync-Stand unbekannt.',
    phase: {
      idle: 'Status: Bereit.',
      syncing: 'Status: Konfiguration wird übertragen.',
      restarting: 'Status: Bifrost wird neu gestartet.',
      failed: 'Status: Synchronisierung fehlgeschlagen.',
    },
    lastRun: {
      ok: 'Letzter Lauf erfolgreich.',
      failed: 'Letzter Lauf fehlgeschlagen.',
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

const isRunning = (status: BifrostSyncStatus | null | undefined) =>
  status?.phase === 'syncing' || status?.phase === 'restarting';

async function readStatus() {
  const result = await getBifrostSyncStatusAction().catch(() => null);
  return result?.success ? result.value : null;
}

type PendingConfirmation = {
  kind: 'confirm-empty' | 'confirm-restart';
  flags: BifrostSyncConfirmation;
};

export function BifrostSyncPanel() {
  const [status, setStatus] = useState<BifrostSyncStatus | null>();
  const [pending, setPending] = useState(false);
  const [startResult, setStartResult] = useState<keyof typeof text.startResult>();
  const [confirmation, setConfirmation] = useState<PendingConfirmation>();

  const loading = status === undefined;
  const running = isRunning(status);
  const showStartResult = startResult && (startResult !== 'started' || !status || running);
  useEffect(() => {
    if (!loading && !running) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;

    async function pollStatus() {
      const next = await readStatus();
      if (cancelled) return;
      setStatus(next);
      if (isRunning(next)) timer = setTimeout(pollStatus, 4_000);
    }

    timer = setTimeout(pollStatus, loading ? 0 : 4_000);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [loading, running]);

  async function refreshStatus() {
    setPending(true);
    try {
      setStatus(await readStatus());
    } finally {
      setPending(false);
    }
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
        setStatus(await readStatus());
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <Card id="bifrost-sync">
      <CardHeader>
        <CardTitle>{text.title}</CardTitle>
        <CardDescription>{text.description}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <SyncStatus status={status} />
        {showStartResult && <p role="status">{text.startResult[startResult]}</p>}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            disabled={!status || running || pending || !!confirmation}
            onClick={() => void startSync()}
          >
            {text.start}
          </Button>
          {status === null && (
            <Button type="button" variant="outline" disabled={pending} onClick={refreshStatus}>
              {text.refresh}
            </Button>
          )}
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

function getStatusText(status: BifrostSyncStatus | null | undefined) {
  if (status === undefined) return text.status.loading;
  if (status === null) return text.status.unavailable;

  const phase = text.status.phase[status.phase];
  if (status.lastRun) return `${phase} ${text.status.lastRun[status.lastRun.result]}`;
  if (status.phase === 'idle') return `${phase} ${text.status.unknown}`;
  return phase;
}

function SyncStatus({ status }: { status: BifrostSyncStatus | null | undefined }) {
  const lastRun = status?.lastRun;
  return (
    <>
      <p role="status">{getStatusText(status)}</p>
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
