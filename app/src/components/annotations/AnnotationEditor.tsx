import { Box, Button, FormikForm, TextAreaField } from '@a-type/ui';
import { useDbClient } from '@tanstack/react-db';

import { m } from '#/paraglide/messages';
import z from 'zod';
import { createAnnotation } from '../../lib/annotations/create';
import type { VerseId } from '../../lib/bible/verse';
import { showActionError } from '../showActionError';
import { readerRoute } from './AnnotationPane';
import cls from './AnnotationEditor.module.css';

export interface AnnotationEditorProps {
  verses: readonly VerseId[];
  addingVerses: boolean;
  onAddingVersesChange: (adding: boolean) => void;
  onCancel: () => void;
  onSaved: () => void | Promise<void>;
}

const schema = z
  .object({
    comment: z.string().optional(),
  })
  .refine(({ comment }) => {
    if (!comment?.trim()) {
      return m.annotation_validation();
    }
    return true;
  });

export function AnnotationEditor({
  verses,
  addingVerses,
  onAddingVersesChange,
  onCancel,
  onSaved,
}: AnnotationEditorProps) {
  const dbClient = useDbClient();
  const { translationId } = readerRoute.useLoaderData();
  const submit = async ({ comment }: { comment: string }) => {
    if (!comment.trim()) return;

    await createAnnotation(dbClient, {
      verses,
      comment,
      translation: translationId,
    });
    await onSaved();
  };

  return (
    <FormikForm
      className={cls.form}
      onSubmit={(values) => submit(values).catch(showActionError)}
      initialValues={{ comment: '' }}
      validate={(values) => {
        const result = schema.safeParse(values);
        if (!result.success) {
          return result.error.flatten().fieldErrors;
        }
        return {};
      }}
    >
      <TextAreaField
        name="comment"
        label={m.annotation_comment_label()}
        autoSize={false}
        placeholder={m.annotation_comment_placeholder()}
        className={cls.commentField}
      />
      <Box full="width" items="center" justify="between" gap="sm">
        <Button
          type="button"
          aria-pressed={addingVerses}
          onClick={() => onAddingVersesChange(!addingVerses)}
        >
          {addingVerses
            ? m.annotation_finish_adding_verses()
            : m.annotation_add_more_verses()}
        </Button>
        <Box items="center" gap="sm">
          <Button type="button" onClick={onCancel}>
            {m.annotation_cancel()}
          </Button>
          <FormikForm.SubmitButton>
            {m.annotation_submit()}
          </FormikForm.SubmitButton>
        </Box>
      </Box>
    </FormikForm>
  );
}
