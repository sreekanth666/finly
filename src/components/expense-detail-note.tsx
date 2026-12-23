import { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, View, type TextInput } from 'react-native';

import { SettingsRow } from './settings-row';
import { TextField } from './text-field';

import { useUpdateExpenseFields } from '@/features/expenses/hooks';

type Pending = { id: string; text: string; stored: string };

/**
 * A note being typed on the detail screen.
 *
 * Only the draft is state here; the saved note is always read from the row, so
 * a save that fails leaves the old value showing. `commit` is safe to call at
 * any time: it writes once, and only if the text changed. Call it before
 * leaving for another screen — blur is not guaranteed to come first, and the
 * edit form would save the old note back over this one.
 */
export function useNoteEditor() {
  const [draft, setDraft] = useState<string | null>(null);
  /* The same text, where the unmount cleanup below can still reach it. */
  const pending = useRef<Pending | null>(null);
  const { run, errorMessage } = useUpdateExpenseFields();

  const flush = useCallback(() => {
    const current = pending.current;
    pending.current = null;
    if (current === null || current.text.trim() === current.stored.trim()) return;
    void run(current.id, { note: current.text });
  }, [run]);

  /* Back, hardware back and the app lock all unmount without a blur. */
  useEffect(() => flush, [flush]);

  return {
    draft,
    errorMessage,
    start: (id: string, stored: string | null) => {
      pending.current = { id, text: stored ?? '', stored: stored ?? '' };
      setDraft(stored ?? '');
    },
    change: (text: string) => {
      if (pending.current !== null) pending.current.text = text;
      setDraft(text);
    },
    commit: () => {
      flush();
      setDraft(null);
    },
  };
}

export type NoteRowProps = {
  note: string | null;
  editor: ReturnType<typeof useNoteEditor>;
  onStart: () => void;
};

function NoteField({ editor }: { editor: NoteRowProps['editor'] }) {
  const input = useRef<TextInput>(null);

  /* Android hides the keyboard without blurring the field. */
  useEffect(() => {
    const subscription = Keyboard.addListener('keyboardDidHide', () => input.current?.blur());
    return () => subscription.remove();
  }, []);

  return (
    <View className="py-3">
      <TextField
        ref={input}
        label="Note"
        placeholder="Add a note"
        value={editor.draft ?? ''}
        onChangeText={editor.change}
        onBlur={editor.commit}
        autoFocus
        multiline
        returnKeyType="done"
        submitBehavior="blurAndSubmit"
      />
    </View>
  );
}

/** The note as a card row; tapping it turns the row into the field. */
export function NoteRow({ note, editor, onStart }: NoteRowProps) {
  if (editor.draft !== null) return <NoteField editor={editor} />;

  return (
    <SettingsRow
      label="Note"
      /* Under the label, where a long note can wrap in full. */
      description={note ?? undefined}
      value={note === null ? 'Add a note' : undefined}
      accessibilityLabel={note === null ? 'Add a note' : `Note: ${note}. Edit`}
      onPress={onStart}
    />
  );
}
