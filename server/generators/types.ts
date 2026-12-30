import type {
  AdAssetContent,
  CampaignRecommendation,
  ChannelId,
  EventBrief,
  GeneratorProvider,
  LandingPageContent,
  RegistrationFormContent,
} from '../types.ts';

export interface TextGenerator {
  readonly provider: GeneratorProvider;
  isAvailable(): boolean;
  generateRecommendations(brief: EventBrief): Promise<CampaignRecommendation[]>;
  generateAdCopy(
    brief: EventBrief,
    channel: ChannelId,
    options?: { variation?: number }
  ): Promise<AdAssetContent>;
  generateLandingPage(
    brief: EventBrief,
    options?: { variation?: number }
  ): Promise<LandingPageContent>;
  generateRegistrationForm(
    brief: EventBrief,
    options?: { variation?: number }
  ): Promise<RegistrationFormContent>;
}
