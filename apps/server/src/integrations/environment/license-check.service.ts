import { Injectable } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { EnvironmentService } from './environment.service';
import { Feature } from '../../common/features';

@Injectable()
export class LicenseCheckService {
  constructor(
    private moduleRef: ModuleRef,
    private environmentService: EnvironmentService,
  ) {}

  isValidEELicense(licenseKey: string): boolean {
    if (this.environmentService.isSelfHosted()) {
      return false;
    }

    if (this.environmentService.isCloud()) {
      return true;
    }

    // Enterprise licensing is not available in this build.
    return false;
  }

  hasFeature(licenseKey: string, feature: string, plan?: string): boolean {
    if (this.environmentService.isSelfHosted()) {
      return this.getLocalFeatures().includes(feature);
    }

    // Enterprise/cloud feature registry is not available in this build.
    return false;
  }

  getFeatures(licenseKey: string): string[] {
    if (this.environmentService.isSelfHosted()) {
      return this.getLocalFeatures();
    }

    // Enterprise licensing is not available in this build.
    return [];
  }

  resolveFeatures(licenseKey: string, plan: string): string[] {
    if (this.environmentService.isSelfHosted()) {
      return this.getLocalFeatures();
    }

    // Cloud feature registry is not available in this build.
    if (this.environmentService.isCloud()) {
      return [];
    }

    return this.getFeatures(licenseKey);
  }

  resolveTier(licenseKey: string, plan: string): string {
    if (this.environmentService.isSelfHosted()) {
      return 'local';
    }

    if (this.environmentService.isCloud()) {
      return plan ?? 'standard';
    }

    return this.getLicenseType(licenseKey) ?? 'free';
  }

  private getLicenseType(licenseKey: string): string | null {
    // Enterprise licensing is not available in this build.
    return null;
  }

  private getLocalFeatures(): string[] {
    return [Feature.API_KEYS, Feature.AUDIT_LOGS, Feature.TEMPLATES];
  }
}
