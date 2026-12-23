import { router, useLocalSearchParams } from 'expo-router';
import { Typography } from 'heroui-native';
import { ChevronRight, ChevronUp, X } from '@/components/icons';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Button } from '@/components/button';
import { Chip, type ChipOption } from '@/components/chip';
import { FormScreen } from '@/components/form-screen';
import { GroupCard } from '@/components/group-card';
import { Icon } from '@/components/icon';
import { SettingsHeading } from '@/components/settings-screen';
import { TextField } from '@/components/text-field';
import { ToggleRow } from '@/components/toggle';
import { freshDraft, withTopic, type ContactDraft } from '@/domain/support/draft';
import { buildSupportEmail, type ReportSections, type ReportTopic } from '@/domain/support/report';
import { DEVELOPER_EMAIL } from '@/domain/txn-detect';
import { useNavigateOnce } from '@/features/navigation/hooks';
import { useDiagnostics } from '@/features/support/diagnostics';
import { sendToDeveloper, sentMessage } from '@/features/support/mail';

const TOPICS: ChipOption<ReportTopic>[] = [
  { id: 'detection', label: 'Detection problem' },
  { id: 'other', label: 'Something else' },
];

const PLACEHOLDERS: Record<ReportTopic, string> = {
  detection: 'What went wrong? A bank whose alerts never arrive, an amount read wrong, a payment filed as something else…',
  other: 'A bug, an idea or a question',
};

/**
 * Writing to the developer (D19). Email only: the user's own mail app opens
 * with the recipient, subject, message and report filled in, and nothing is
 * sent until they press send there.
 *
 * Every section of the report can be switched off, and the preview below is
 * exactly what the email will contain — built from counts and bank names,
 * never from amounts, payees or message text.
 *
 * Once the mail app has the message, the form starts over so the same report
 * is not sent twice by accident. Finly cannot tell a sent email from a
 * cancelled one (see `mail.ts`), so the old draft is kept aside and offered
 * back until the user starts editing the new one.
 */
export default function ContactScreen() {
  const params = useLocalSearchParams<{ topic?: string }>();
  const navigate = useNavigateOnce();

  const startTopic: ReportTopic = params.topic === 'detection' ? 'detection' : 'other';
  const [draft, setDraft] = useState<ContactDraft>(() => freshDraft(startTopic));
  const { topic, text, sections } = draft;
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isAttachmentOpen, setIsAttachmentOpen] = useState(false);
  const [isSending, setIsSending] = useState(false);
  /* What happened on the last send, and the draft it took, while that can
     still be brought back. Both go on the next edit. */
  const [outcome, setOutcome] = useState<{ message: string; previous: ContactDraft | null } | null>(null);

  const diagnostics = useDiagnostics(sections.shapes, sections.labelled);

  const email = useMemo(
    () =>
      buildSupportEmail({
        topic,
        userText: text,
        sections,
        app: diagnostics.app,
        device: diagnostics.device,
        status: diagnostics.status,
        summary: diagnostics.summary,
        templates: diagnostics.templates,
        shapes: diagnostics.shapes,
        labelled: diagnostics.labelled,
      }),
    [topic, text, sections, diagnostics],
  );

  const edit = (change: (current: ContactDraft) => ContactDraft) => {
    setDraft(change);
    setOutcome(null);
  };
  const chooseTopic = (next: ReportTopic) => edit((current) => withTopic(current, next));
  const setText = (next: string) => edit((current) => ({ ...current, text: next }));
  const toggle = (key: keyof ReportSections) => (next: boolean) =>
    edit((current) => ({ ...current, sections: { ...current.sections, [key]: next } }));

  const send = async () => {
    setIsSending(true);
    try {
      const route = await sendToDeveloper(email);
      /* Nothing opened, so nothing was handed over: the draft stays put. */
      const isHandedOff = route !== 'failed';
      setOutcome({ message: sentMessage(route), previous: isHandedOff ? draft : null });
      if (isHandedOff) {
        setDraft(freshDraft(startTopic));
        setIsAttachmentOpen(false);
      }
    } finally {
      setIsSending(false);
    }
  };

  const previous = outcome?.previous ?? null;
  const bringBack = (draftToRestore: ContactDraft) => {
    setDraft(draftToRestore);
    setOutcome(null);
  };

  return (
    <FormScreen
      title="Contact the developer"
      closeIcon={X}
      closeLabel="Close"
      onClose={() => router.back()}
      contentContainerClassName="gap-3.5 px-5 pb-6 pt-3"
      footer={
        <View className="gap-2.5">
          {outcome !== null && (
            <Typography accessibilityRole="alert" className="type-body-sm text-center text-muted">
              {outcome.message}
            </Typography>
          )}
          {previous !== null && (
            <Button
              tone="text"
              size="sm"
              label="Didn’t send it? Bring your message back."
              onPress={() => bringBack(previous)}
            />
          )}
          <Typography className="type-body-sm text-center text-muted">
            Opens your mail app. Nothing goes until you press send.
          </Typography>
          <Button
            label="Write the email"
            isDisabled={isSending || (text.trim().length === 0 && email.attachment === null)}
            onPress={() => void send()}
          />
        </View>
      }>
      {/* Side by side where they fit, one above the other on a narrow phone
          rather than cut short. */}
      <View accessibilityLabel="What is it about?" className="flex-row flex-wrap gap-2">
        {TOPICS.map((option) => (
          <Chip
            key={option.id}
            label={option.label}
            size="lg"
            selected={option.id === topic}
            onPress={() => chooseTopic(option.id)}
            className="grow basis-36"
          />
        ))}
      </View>

      <TextField
        label="Your message"
        placeholder={PLACEHOLDERS[topic]}
        value={text}
        onChangeText={setText}
        multiline
        numberOfLines={5}
        accessibilityLabel="Your message"
      />

      <SettingsHeading label="Also send" />
      <GroupCard className="pl-5 pr-3.5">
        <ToggleRow
          tall
          label="App and phone details"
          description="Versions, model, language, time zone"
          value={sections.appDevice}
          onValueChange={toggle('appDevice')}
        />
        <ToggleRow
          tall
          label="How detection is doing"
          description="Settings, listener and counts by bank, no amounts"
          value={sections.detection}
          onValueChange={toggle('detection')}
        />
        <ToggleRow
          tall
          label="Messages Finly misread"
          description="Up to 10, names and numbers hidden, dates kept"
          value={sections.shapes}
          onValueChange={toggle('shapes')}
        />
        <ToggleRow
          tall
          label="Help improve detection"
          description="Up to 300 you reviewed and what you did, names and numbers hidden, dates kept"
          value={sections.labelled}
          onValueChange={toggle('labelled')}
        />
      </GroupCard>
      <Button
        tone="text"
        size="sm"
        label="One message read wrong? Send it from the review inbox."
        onPress={() => navigate('/inbox')}
      />

      <GroupCard>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: isPreviewOpen }}
          onPress={() => setIsPreviewOpen((open) => !open)}
          className="min-h-[54px] flex-row items-center justify-between gap-3 py-2 active:opacity-60">
          <Typography type="body" className="flex-1">
            See exactly what is sent
          </Typography>
          <Icon icon={isPreviewOpen ? ChevronUp : ChevronRight} color="muted" size={18} />
        </Pressable>

        {isPreviewOpen && (
          <View className="gap-2 py-3">
            <Typography className="type-caption text-muted">{`To: ${DEVELOPER_EMAIL}`}</Typography>
            <Typography className="type-caption text-muted">{`Subject: ${email.subject}`}</Typography>
            <Typography type="body-sm" selectable>
              {email.body}
            </Typography>
          </View>
        )}

        {isPreviewOpen && email.attachment !== null && (
          <View className="gap-2 py-1">
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: isAttachmentOpen }}
              onPress={() => setIsAttachmentOpen((current) => !current)}
              className="min-h-12 flex-row items-center justify-between gap-3 active:opacity-60">
              <Typography type="body-sm" weight="semibold" className="shrink">
                {`Attached: ${email.attachment.name}`}
              </Typography>
              <Typography type="body-sm" weight="semibold" className="text-link">
                {isAttachmentOpen ? 'Hide' : 'Show all of it'}
              </Typography>
            </Pressable>
            {isAttachmentOpen && (
              <Typography type="body-xs" selectable>
                {email.attachment.text}
              </Typography>
            )}
          </View>
        )}
      </GroupCard>
    </FormScreen>
  );
}
