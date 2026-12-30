import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  evaluateAdCompliance,
  evaluateLandingPageCompliance,
  evaluateRegistrationFormCompliance,
} from '../server/compliance.ts';

describe('Step 4 Compliance Checks', () => {
  it('blocks Google Search headline exceeding 30 characters', () => {
    const violations = evaluateAdCompliance({
      kind: 'ad',
      channel: 'google_search',
      headline: 'Join Connected University Online MBA', // 36 chars
      body: 'Live Q&A with faculty and advisors on Jan 14. Save your seat.',
      cta: 'Register Now',
    });

    assert.equal(violations.length, 1);
    assert.equal(violations[0].rule, 'channel_limit');
    assert.equal(violations[0].field, 'headline');
    assert.equal(violations[0].limit, 30);
    assert.equal(violations[0].actual, 36);
  });

  it('blocks Google Search description exceeding 90 characters', () => {
    const violations = evaluateAdCompliance({
      kind: 'ad',
      channel: 'google_search',
      headline: 'Online MBA Webinar Jan 14', // 25 chars
      body: 'Join Connected University for a comprehensive online webinar covering curriculum, deadlines, tuition, and live faculty Q&A.', // 123 chars
      cta: 'Reserve Seat',
    });

    assert.equal(violations.length, 1);
    assert.equal(violations[0].rule, 'channel_limit');
    assert.equal(violations[0].field, 'body');
    assert.equal(violations[0].limit, 90);
  });

  it('passes compliant Google Search ad copy within limits', () => {
    const violations = evaluateAdCompliance({
      kind: 'ad',
      channel: 'google_search',
      headline: 'Online MBA Webinar Jan 14', // 25 chars
      body: 'Meet Connected University faculty and review program pacing live on Jan 14.', // 75 chars
      cta: 'Reserve Seat',
    });

    assert.equal(violations.length, 0);
  });

  it('blocks copy promising admission or acceptance', () => {
    const violations = evaluateAdCompliance({
      kind: 'ad',
      channel: 'meta',
      headline: 'Guaranteed Admission This Spring',
      body: 'Attend our webinar and you will be admitted to the Online MBA program.',
      cta: 'Register',
    });

    assert.ok(violations.some((v) => v.rule === 'prohibited_promise'));
    assert.ok(violations.length >= 2);
  });

  it('blocks landing page copy promising job placement or salary outcomes', () => {
    const violations = evaluateLandingPageCompliance({
      kind: 'landing_page',
      headline: 'Online MBA Preview',
      subheadline: 'Double your salary after graduation',
      summary: 'Our graduates receive guaranteed job placement in top firms.',
      highlights: ['Flexible schedule', 'Faculty mentorship'],
      ctaLabel: 'Register Now',
      contactEmail: 'admissions@connected.example.edu',
      eventDateLabel: 'Jan 14, 2027',
      slug: 'online-mba-preview',
    });

    assert.equal(violations.filter((v) => v.rule === 'prohibited_promise').length, 2);
  });

  it('blocks registration form missing an enabled email-consent field', () => {
    const violations = evaluateRegistrationFormCompliance({
      kind: 'registration_form',
      title: 'Event Registration',
      intro: 'Sign up below.',
      submitLabel: 'Submit',
      confirmationMessage: 'Thanks for signing up.',
      fields: [
        { id: 'email', label: 'Email', type: 'email', required: true, enabled: true },
        {
          id: 'email_consent',
          label: 'Email Consent',
          type: 'email_consent',
          required: true,
          enabled: false,
        },
      ],
    });

    assert.equal(violations.length, 1);
    assert.equal(violations[0].rule, 'missing_email_consent');
  });

  it('passes registration form with enabled email-consent field', () => {
    const violations = evaluateRegistrationFormCompliance({
      kind: 'registration_form',
      title: 'Event Registration',
      intro: 'Sign up below.',
      submitLabel: 'Submit',
      confirmationMessage: 'Thanks for signing up.',
      fields: [
        { id: 'email', label: 'Email', type: 'email', required: true, enabled: true },
        {
          id: 'email_consent',
          label: 'Email Consent',
          type: 'email_consent',
          required: true,
          enabled: true,
          consentText: 'I agree to receive admissions updates by email.',
        },
      ],
    });

    assert.equal(violations.length, 0);
  });
});
