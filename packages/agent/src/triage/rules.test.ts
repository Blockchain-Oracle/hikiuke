import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyRules, type MailFacts } from './rules.ts';

function mail(partial: Partial<MailFacts>): MailFacts {
  return {
    from: 'Someone <someone@example.com>',
    fromAddress: 'someone@example.com',
    subject: '',
    text: '',
    labels: [],
    bulk: false,
    ...partial,
  };
}

test('one-time codes are filed, never surfaced', () => {
  const cases = [
    mail({ subject: 'QIE Hackathon - Sign In Verification Code', text: 'Your code is 482913' }),
    mail({ subject: '482913 is your Luma code' }),
    mail({ subject: 'Your login code', text: 'Use 5521 to sign in.' }),
  ];
  for (const c of cases) assert.equal(applyRules(c)?.bucket, 'filed', c.subject);
});

test("the owner's own sign-ins and app approvals are filed", () => {
  const signIn = mail({
    subject: 'New sign-in to Luma',
    fromAddress: 'no-reply@luma.com',
    text: 'We noticed a new sign-in to your account.',
  });
  assert.equal(applyRules(signIn)?.rule, 'own-sign-in');
  const access = mail({
    subject: 'You shared some Google Account data with Luma',
    fromAddress: 'no-reply@accounts.google.com',
  });
  assert.equal(applyRules(access)?.rule, 'own-app-access');
});

test('account danger always reaches the owner, even with a code in it', () => {
  const danger = mail({
    subject: 'Your password was changed',
    text: 'If this was not you, use code 123456 to recover.',
    fromAddress: 'security@example.com',
  });
  assert.equal(applyRules(danger)?.bucket, 'needs_you');
});

test('a person asking something is left to the classifier', () => {
  const ask = mail({
    from: 'Dana Ito <dana@northwind.co>',
    fromAddress: 'dana@northwind.co',
    subject: 'Can we move Thursday to Friday?',
    text: 'Would 10:00 on Friday work?',
  });
  assert.equal(applyRules(ask), null);
});
