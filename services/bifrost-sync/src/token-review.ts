import { type AuthenticationV1Api, Observable } from '@kubernetes/client-node';

export function createTokenReviewer(
  client: Pick<AuthenticationV1Api, 'createTokenReview'>,
  expectedUsername: string,
  timeoutMs = 5000,
) {
  return async (token: string): Promise<boolean> => {
    const signal = AbortSignal.timeout(timeoutMs);
    const { status } = await client.createTokenReview(
      {
        body: {
          apiVersion: 'authentication.k8s.io/v1',
          kind: 'TokenReview',
          spec: { token, audiences: ['bifrost-sync'] },
        },
      },
      {
        middleware: [
          {
            pre(context) {
              context.setSignal(signal);
              return new Observable(Promise.resolve(context));
            },
            post: (context) => new Observable(Promise.resolve(context)),
          },
        ],
        middlewareMergeStrategy: 'append',
      },
    );
    if (!status) throw new Error('TokenReview unavailable');
    return (
      !status.error &&
      status.authenticated === true &&
      status.user?.username === expectedUsername &&
      status.audiences?.includes('bifrost-sync') === true
    );
  };
}
