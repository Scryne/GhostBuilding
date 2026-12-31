/** Hatayı Sentry'ye bildirir. SDK yalnız DSN varken ve hata anında yüklenir; ana parçaya girmez. */
export const REPORTING = Boolean(process.env.NEXT_PUBLIC_SENTRY_DSN);

export function reportError(error: unknown): void {
  if (process.env.NEXT_PUBLIC_SENTRY_DSN) {
    void import("@sentry/nextjs").then((Sentry) => Sentry.captureException(error));
  }
}
