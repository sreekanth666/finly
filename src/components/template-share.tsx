import { Typography } from 'heroui-native';
import { Mail, Share2 } from '@/components/icons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Button } from './button';
import { TextField } from './text-field';

import type { ReadingSummary, TemplateSpec } from '@/domain/txn-detect';
import { buildContribution, emailDeveloper, shareContribution } from '@/features/capture/templates';
import { sentMessage } from '@/features/support/mail';

export type TemplateShareProps = {
  /** Already masked — see `maskMessage`. */
  maskedMessage: string;
  /** The taught format, when there is one; null for a plain "this was misread". */
  template: TemplateSpec | null;
  /** For the subject line; only a sender id ever reaches it. */
  sender: string | null;
  /** The bank's name, for the subject when there is no sender id. */
  issuer?: string | null;
  /** What Finly made of the message, for a plain misread. */
  reading?: ReadingSummary | null;
  /** The link shown while closed. */
  collapsedLabel?: string;
  initiallyOpen?: boolean;
};

/**
 * Sending a misread message, or a format the user taught, to the developer
 * (D18) — so the next update reads it for everyone.
 *
 * The email is written here and shown in full, editable, before anything
 * leaves: reference numbers, card digits and UPI ids are already scrambled,
 * but a payee's name cannot be told from a merchant's, and only the person
 * sending can judge what else to take out. "Email the developer" opens their
 * own mail app, addressed and filled in; they press send, or don't. Finly
 * itself sends nothing.
 */
export function TemplateShare({
  maskedMessage,
  template,
  sender,
  issuer = null,
  reading = null,
  collapsedLabel = 'Read this wrong? Send it to the developer, masked',
  initiallyOpen = false,
}: TemplateShareProps) {
  const [isOpen, setIsOpen] = useState(initiallyOpen);
  const [draft] = useState(() => buildContribution({ maskedMessage, template, sender, issuer, reading }));
  const [body, setBody] = useState(draft.body);
  const [isSending, setIsSending] = useState(false);
  const [outcome, setOutcome] = useState<string | null>(null);

  if (!isOpen) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={() => setIsOpen(true)}
        className="min-h-12 justify-center self-start active:opacity-60">
        <Typography className="type-button text-link">
          {collapsedLabel}
        </Typography>
      </Pressable>
    );
  }

  const send = async (how: 'email' | 'share') => {
    setIsSending(true);
    try {
      if (how === 'email') setOutcome(sentMessage(await emailDeveloper(draft.subject, body)));
      else await shareContribution(draft.subject, body);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <View className="gap-3 rounded-3xl bg-surface p-4">
      <Typography className="type-caption text-muted">
        {template === null
          ? 'Reference numbers, card digits and UPI ids are scrambled. Remove anything else you would rather not send, such as a person’s name. Nothing is sent until you send it from your mail app.'
          : 'Reference numbers, card digits and UPI ids are scrambled, and names after “Dear” and your own name are left out of the template. The words in quotes after “a:” are the ones Finly looks for — remove anything else you would rather not send. Nothing is sent until you send it from your mail app.'}
      </Typography>
      <TextField value={body} onChangeText={setBody} multiline numberOfLines={8} accessibilityLabel="Email to the developer" />
      <Button
        icon={Mail}
        label="Email the developer"
        isDisabled={isSending || body.trim().length === 0}
        onPress={() => void send('email')}
      />
      {outcome !== null && (
        <Typography className="type-caption text-muted">
          {outcome}
        </Typography>
      )}
      <View className="flex-row gap-3">
        <View className="flex-1">
          <Button label="Not now" tone="secondary" size="sm" onPress={() => setIsOpen(false)} />
        </View>
        <View className="flex-1">
          <Button
            icon={Share2}
            label="Share instead"
            tone="secondary"
            size="sm"
            isDisabled={isSending || body.trim().length === 0}
            onPress={() => void send('share')}
          />
        </View>
      </View>
    </View>
  );
}
