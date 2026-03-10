import { Page, CDPSession } from '@playwright/test';

export class VirtualAuthenticator {
  private session: CDPSession | null = null;
  private authenticatorId: string | null = null;

  async setup(page: Page): Promise<void> {
    this.session = await page.context().newCDPSession(page);
    await this.session.send('WebAuthn.enable');
    const result = await this.session.send('WebAuthn.addVirtualAuthenticator', {
      options: {
        protocol: 'ctap2',
        transport: 'internal',
        hasResidentKey: true,
        hasUserVerification: true,
        isUserVerified: true,
        automaticPresenceSimulation: true,
      },
    });
    this.authenticatorId = result.authenticatorId;
  }

  async teardown(): Promise<void> {
    if (this.session && this.authenticatorId) {
      try {
        await this.session.send('WebAuthn.removeVirtualAuthenticator', {
          authenticatorId: this.authenticatorId,
        });
        await this.session.send('WebAuthn.disable');
      } catch {
        // Authenticator may already be removed or session closed
      }
      this.authenticatorId = null;
    }
  }
}
