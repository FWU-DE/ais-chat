import type { AuthenticationV1Api } from '@kubernetes/client-node';

export function createTokenReviewer(
  client: Pick<AuthenticationV1Api, 'createTokenReview'>,
  expectedUsername: string,
) {
  return async (token: string): Promise<boolean> => {
    const { status } = await client.createTokenReview({
      body: {
        apiVersion: 'authentication.k8s.io/v1',
        kind: 'TokenReview',
        spec: { token, audiences: ['bifrost-sync'] },
      },
    });
    if (!status || status.error) throw new Error('TokenReview unavailable');
    return (
      status.authenticated === true &&
      status.user?.username === expectedUsername &&
      status.audiences?.includes('bifrost-sync') === true
    );
  };
}
