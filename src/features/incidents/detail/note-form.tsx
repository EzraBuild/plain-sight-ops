import { zodResolver } from '@hookform/resolvers/zod';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { addNoteRequestSchema } from '@/api/schemas';
import { useAnnounce } from '@/components/announcer';
import { Button } from '@/components/ui/button';
import { Field, Textarea } from '@/components/ui/form-controls';
import { useHotkeys } from '@/lib/hotkeys';
import { useAddNote } from '../api/mutations';

const noteFormSchema = z.object({ message: addNoteRequestSchema.shape.message });

/**
 * The note appears in the timeline as soon as it is submitted, so the box is
 * cleared right away. If saving fails, the text is put back so nothing the
 * user wrote is lost.
 */
export function NoteForm({ incidentId }: { incidentId: string }) {
  const addNote = useAddNote(incidentId);
  const announce = useAnnounce();
  const [saveFailed, setSaveFailed] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    setFocus,
    formState: { errors },
  } = useForm({ resolver: zodResolver(noteFormSchema), defaultValues: { message: '' } });

  useHotkeys({ n: () => setFocus('message') }, { scope: formRef });

  const submit = handleSubmit(({ message }) => {
    setSaveFailed(false);
    reset();
    // The submit button is disabled while saving; keep focus in the box for the next note.
    setFocus('message');
    addNote.mutate(
      { message },
      {
        onSuccess: () => announce('Note added.'),
        onError: () => {
          setValue('message', message);
          setSaveFailed(true);
          setFocus('message');
        },
      },
    );
  });

  const error =
    errors.message?.message ??
    (saveFailed ? "Your note wasn't saved. Your text is still here, so you can try again." : undefined);

  return (
    <form ref={formRef} onSubmit={(event) => void submit(event)} noValidate className="space-y-2">
      <Field id={`note-${incidentId}`} label="Add a note" hint="Plain text. Press Ctrl+Enter to add it." error={error} required>
        {(control) => (
          <Textarea
            {...control}
            {...register('message')}
            rows={3}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
                event.preventDefault();
                void submit();
              }
            }}
          />
        )}
      </Field>
      <div className="flex justify-end">
        <Button type="submit" variant="primary" size="sm" isLoading={addNote.isPending}>
          Add note
        </Button>
      </div>
    </form>
  );
}
