import { CHANNEL_SPECS } from './constants.ts';
import type {
  AdAssetContent,
  AssetContent,
  ComplianceViolation,
  LandingPageContent,
  RegistrationFormContent,
} from './types.ts';

interface ProhibitedRule {
  label: string;
  pattern: RegExp;
}

const PROHIBITED_PROMISE_RULES: ProhibitedRule[] = [
  {
    label: 'admission guarantee',
    pattern: /\b(guaranteed?|certain|assured|automatic|instant|100%\s*)\s+(admission|acceptance|enrollment|admit|spot|seat)\b/i,
  },
  {
    label: 'admission outcome promise',
    pattern: /\b(you\s+will\s+be\s+admitted|you're\s+guaranteed\s+in|you\s+are\s+guaranteed\s+in|definitely\s+get\s+admitted|no\s+rejection|acceptance\s+guaranteed|admission\s+guaranteed|everyone\s+(is|gets)\s+accepted|admit\s+everyone)\b/i,
  },
  {
    label: 'job or placement guarantee',
    pattern: /\b(guaranteed?|certain|assured|100%\s*|promised)\s+(job|jobs|employment|placement|career|hire|hired|role|offer)\b/i,
  },
  {
    label: 'job outcome promise',
    pattern: /\b(job\s+guaranteed|placement\s+guaranteed|employment\s+guaranteed|you\s+will\s+get\s+hired|definitely\s+get\s+hired|land\s+a\s+job\s+guaranteed)\b/i,
  },
  {
    label: 'salary or ROI guarantee',
    pattern: /\b(guaranteed?|promised|assured)\s+(salary|income|raise|promotion|roi|return\s+on\s+investment|earnings?)\b/i,
  },
  {
    label: 'earnings promise',
    pattern: /\b(double\s+your\s+salary|triple\s+your\s+income|salary\s+guaranteed|income\s+guaranteed|promised\s+outcomes?|guaranteed\s+outcomes?|guaranteed\s+success)\b/i,
  },
];

function checkProhibitedText(
  field: string,
  text: string | undefined,
  violations: ComplianceViolation[]
): void {
  if (!text) return;
  for (const rule of PROHIBITED_PROMISE_RULES) {
    const match = text.match(rule.pattern);
    if (match) {
      violations.push({
        rule: 'prohibited_promise',
        field,
        matched: match[0],
        message: `${field} promises an admission or career outcome ("${match[0]}"). Remove guarantees and use accurate, verifiable phrasing.`,
      });
    }
  }
}

export function evaluateAdCompliance(content: AdAssetContent): ComplianceViolation[] {
  const violations: ComplianceViolation[] = [];
  const spec = CHANNEL_SPECS[content.channel];

  if (content.headline.length > spec.limits.headline) {
    violations.push({
      rule: 'channel_limit',
      field: 'headline',
      limit: spec.limits.headline,
      actual: content.headline.length,
      message: `${spec.shortLabel} ${spec.headlineLabel.toLowerCase()} exceeds ${spec.limits.headline} characters (${content.headline.length}/${spec.limits.headline}).`,
    });
  }

  if (content.body.length > spec.limits.body) {
    violations.push({
      rule: 'channel_limit',
      field: 'body',
      limit: spec.limits.body,
      actual: content.body.length,
      message: `${spec.shortLabel} ${spec.bodyLabel.toLowerCase()} exceeds ${spec.limits.body} characters (${content.body.length}/${spec.limits.body}).`,
    });
  }

  if (content.cta.length > spec.limits.cta) {
    violations.push({
      rule: 'channel_limit',
      field: 'cta',
      limit: spec.limits.cta,
      actual: content.cta.length,
      message: `${spec.shortLabel} CTA exceeds ${spec.limits.cta} characters (${content.cta.length}/${spec.limits.cta}).`,
    });
  }

  checkProhibitedText(spec.headlineLabel, content.headline, violations);
  checkProhibitedText(spec.bodyLabel, content.body, violations);
  checkProhibitedText('CTA', content.cta, violations);

  return violations;
}

export function evaluateLandingPageCompliance(
  content: LandingPageContent
): ComplianceViolation[] {
  const violations: ComplianceViolation[] = [];

  checkProhibitedText('Headline', content.headline, violations);
  checkProhibitedText('Subheadline', content.subheadline, violations);
  checkProhibitedText('Summary', content.summary, violations);
  content.highlights.forEach((item, index) => {
    checkProhibitedText(`Highlight ${index + 1}`, item, violations);
  });
  checkProhibitedText('CTA Label', content.ctaLabel, violations);

  return violations;
}

export function evaluateRegistrationFormCompliance(
  content: RegistrationFormContent
): ComplianceViolation[] {
  const violations: ComplianceViolation[] = [];

  const hasEnabledConsent = content.fields.some(
    (field) => field.type === 'email_consent' && field.enabled
  );

  if (!hasEnabledConsent) {
    violations.push({
      rule: 'missing_email_consent',
      field: 'fields',
      message:
        'Registration form must include an enabled email-consent checkbox field before approval.',
    });
  }

  checkProhibitedText('Form Title', content.title, violations);
  checkProhibitedText('Form Intro', content.intro, violations);
  checkProhibitedText('Submit Label', content.submitLabel, violations);
  checkProhibitedText('Confirmation Message', content.confirmationMessage, violations);
  content.fields.forEach((field) => {
    if (field.enabled) {
      checkProhibitedText(`Field "${field.label}"`, field.label, violations);
      checkProhibitedText(
        `Consent text "${field.label}"`,
        field.consentText,
        violations
      );
    }
  });

  return violations;
}

export function evaluateAssetCompliance(content: AssetContent): ComplianceViolation[] {
  if (content.kind === 'ad') {
    return evaluateAdCompliance(content);
  }
  if (content.kind === 'landing_page') {
    return evaluateLandingPageCompliance(content);
  }
  return evaluateRegistrationFormCompliance(content);
}
