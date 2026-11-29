import Image from 'next/image';

/** The ways into a Hikiuke account. No passwords: only these providers. */
export const SIGN_IN_PROVIDERS = ['google', 'github'] as const;
export type SignInProvider = (typeof SIGN_IN_PROVIDERS)[number];

export const PROVIDER_NAME: Record<SignInProvider, string> = {
  google: 'Google',
  github: 'GitHub',
};

export function isSignInProvider(value: unknown): value is SignInProvider {
  return SIGN_IN_PROVIDERS.includes(value as SignInProvider);
}

const LOGO_SIZE = 16;

/** The provider's real mark; GitHub's swaps for light and dark. */
export function ProviderLogo({ provider }: { provider: SignInProvider }) {
  if (provider === 'google') {
    return <Image src="/logos/google.svg" alt="" width={LOGO_SIZE} height={LOGO_SIZE} />;
  }
  return (
    <>
      <Image
        src="/logos/github-light.svg"
        alt=""
        width={LOGO_SIZE}
        height={LOGO_SIZE}
        className="dark:hidden"
      />
      <Image
        src="/logos/github-dark.svg"
        alt=""
        width={LOGO_SIZE}
        height={LOGO_SIZE}
        className="hidden dark:block"
      />
    </>
  );
}
