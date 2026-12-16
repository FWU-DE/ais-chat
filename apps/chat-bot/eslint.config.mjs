import nextJsConfig from '@ais-chat/eslint-config/nextjs';

const eslintConfig = [
  ...nextJsConfig,
  {
    settings: {
      linkComponents: [{ name: 'Link', linkAttribute: 'href' }],
    },
    rules: {
      'no-restricted-imports': [
        'error',
        {
          name: '@ai-sdk/ui-utils',
          importNames: ['Message'],
          message: "Please import Message directly from '@ai' instead.",
        },
        {
          name: '@ai-sdk/react',
          importNames: ['Message'],
          message: "Please import Message directly from '@ai' instead.",
        },
        {
          name: '@ai-sdk/ui-utils',
          importNames: ['UIMessage'],
          message: "Please import UIMessage directly from '@ai' instead.",
        },
        {
          name: 'next-auth/jwt',
          importNames: ['getToken'],
          message: "Do not import 'getToken' from 'next-auth/jwt'. Use the auth() wrapper instead.",
        },
      ],
      'turbo/no-undeclared-env-vars': ['warn'],
    },
  },
  {
    // Reading Web Storage during render causes hydration errors; go through useSessionStorageState.
    files: ['src/**/*.{ts,tsx}'],
    ignores: [
      '**/*.test.{ts,tsx}',
      'src/hooks/use-session-storage-state.ts',
      // Existing direct access, only in effects or helpers not used during render.
      'src/auth/SessionClearer.tsx',
      'src/components/providers/cookie-provider.tsx',
      'src/utils/shared-chat-storage.ts',
    ],
    rules: {
      'no-restricted-globals': [
        'error',
        {
          name: 'sessionStorage',
          message:
            'Use useSessionStorageState (or read/writeSessionStorage) from @/hooks/use-session-storage-state to avoid hydration errors.',
        },
        {
          name: 'localStorage',
          message:
            'Reading localStorage during render causes hydration errors. Read it via useSyncExternalStore with a server snapshot.',
        },
      ],
      'no-restricted-properties': [
        'error',
        ...['window', 'globalThis'].flatMap((object) => [
          {
            object,
            property: 'sessionStorage',
            message:
              'Use useSessionStorageState (or read/writeSessionStorage) from @/hooks/use-session-storage-state to avoid hydration errors.',
          },
          {
            object,
            property: 'localStorage',
            message:
              'Reading localStorage during render causes hydration errors. Read it via useSyncExternalStore with a server snapshot.',
          },
        ]),
      ],
    },
  },
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
    },
    files: ['**/*.test.ts'],
  },
  {
    ignores: ['e2e/**/*.js'],
  },
];

export default eslintConfig;
