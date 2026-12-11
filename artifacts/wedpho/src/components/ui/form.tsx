import * as React from 'react';
import * as LabelPrimitive from '@radix-ui/react-label';
import { Slot } from '@radix-ui/react-slot';
import {
  Controller,
  FormProvider,
  useFormContext,
  type ControllerProps,
  type FormProviderProps,
  type FieldPath,
  type FieldValues,
} from 'react-hook-form';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { useI18n } from '@/lib/i18n';

function collectFieldErrors(value: unknown, path = ''): string[] {
  if (!value || typeof value !== 'object') return [];
  const record = value as Record<string, unknown>;
  if (typeof record.message === 'string' && record.message.trim()) {
    return [record.message];
  }

  return Object.entries(record)
    .filter(([key]) => key !== 'ref' && key !== 'types')
    .flatMap(([key, child]) => collectFieldErrors(child, path ? `${path}.${key}` : key));
}

function FormValidationSummary() {
  const { formState } = useFormContext();
  const { bi } = useI18n();
  const messages = collectFieldErrors(formState.errors);
  if (!formState.isSubmitted || messages.length === 0) return null;

  return (
    <div className="mb-4 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive" role="alert" data-testid="status-form-validation">
      <p className="font-semibold">{bi('Please correct the following before saving:', 'يرجى تصحيح الحقول التالية قبل الحفظ:')}</p>
      <ul className="mt-1 list-inside list-disc space-y-1">
        {messages.map((message, index) => <li key={`${message}-${index}`}>{message}</li>)}
      </ul>
    </div>
  );
}

function fieldLabel(field: string): string {
  return field
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[._]/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function getSubmissionMessages(error: unknown): string[] {
  if (typeof error === 'string' && error.trim()) return [error];
  if (!error || typeof error !== 'object') return [];

  const data = 'data' in error ? (error as { data?: unknown }).data : error;
  if (typeof data === 'string' && data.trim()) return [data];
  if (!data || typeof data !== 'object') return [];
  const payload = data as Record<string, unknown>;
  const validationErrors = payload.errors;

  if (validationErrors && typeof validationErrors === 'object') {
    const messages = Object.entries(validationErrors as Record<string, unknown>)
      .flatMap(([field, fieldErrors]) => {
        const values = Array.isArray(fieldErrors) ? fieldErrors : [fieldErrors];
        return values
          .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
          .map((message) => `${fieldLabel(field)}: ${message}`);
      });
    if (messages.length > 0) return messages;
  }

  for (const key of ['error', 'detail', 'message', 'title']) {
    if (typeof payload[key] === 'string' && payload[key].trim()) return [payload[key] as string];
  }
  return [];
}

export function FormSubmissionError({ error }: { error: unknown }) {
  const { bi } = useI18n();
  if (!error) return null;
  const messages = getSubmissionMessages(error);
  const visibleMessages = messages.length > 0
    ? messages
    : [bi('We couldn’t save this information. Check the fields and try again.', 'تعذر حفظ هذه البيانات. تحقق من الحقول وحاول مرة أخرى.')];

  return (
    <div className="mb-4 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive" role="alert" data-testid="status-form-submit-error">
      <ul className="list-inside list-disc space-y-1">
        {visibleMessages.map((message, index) => <li key={`${message}-${index}`}>{message}</li>)}
      </ul>
    </div>
  );
}

type WedphoFormProviderProps<
  TFieldValues extends FieldValues,
  TContext,
  TTransformedValues,
> = FormProviderProps<TFieldValues, TContext, TTransformedValues> & {
  showValidationSummary?: boolean;
};

const Form = <
  TFieldValues extends FieldValues = FieldValues,
  TContext = unknown,
  TTransformedValues = TFieldValues,
>(
  props: WedphoFormProviderProps<TFieldValues, TContext, TTransformedValues>,
) => {
  const { children, showValidationSummary = true, ...methods } = props;
  return (
    <FormProvider {...methods}>
      {showValidationSummary && <FormValidationSummary />}
      {children}
    </FormProvider>
  );
};

type FormFieldContextValue<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
> = {
  name: TName;
};

const FormFieldContext = React.createContext<FormFieldContextValue | null>(
  null,
);

const FormField = <
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
>({
  ...props
}: ControllerProps<TFieldValues, TName>) => {
  return (
    <FormFieldContext.Provider value={{ name: props.name }}>
      <Controller {...props} />
    </FormFieldContext.Provider>
  );
};

const useFormField = () => {
  const fieldContext = React.useContext(FormFieldContext);
  const itemContext = React.useContext(FormItemContext);
  const { getFieldState, formState } = useFormContext();

  if (!fieldContext) {
    throw new Error('useFormField should be used within <FormField>');
  }

  if (!itemContext) {
    throw new Error('useFormField should be used within <FormItem>');
  }

  const fieldState = getFieldState(fieldContext.name, formState);

  const { id } = itemContext;

  return {
    id,
    name: fieldContext.name,
    formItemId: `${id}-form-item`,
    formDescriptionId: `${id}-form-item-description`,
    formMessageId: `${id}-form-item-message`,
    ...fieldState,
  };
};

type FormItemContextValue = {
  id: string;
};

const FormItemContext = React.createContext<FormItemContextValue | null>(null);

const FormItem = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => {
  const id = React.useId();

  return (
    <FormItemContext.Provider value={{ id }}>
      <div ref={ref} className={cn('space-y-2', className)} {...props} />
    </FormItemContext.Provider>
  );
});
FormItem.displayName = 'FormItem';

const FormLabel = React.forwardRef<
  React.ElementRef<typeof LabelPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof LabelPrimitive.Root>
>(({ className, ...props }, ref) => {
  const { error, formItemId } = useFormField();

  return (
    <Label
      ref={ref}
      className={cn(error && 'text-destructive', className)}
      htmlFor={formItemId}
      {...props}
    />
  );
});
FormLabel.displayName = 'FormLabel';

const FormControl = React.forwardRef<
  React.ElementRef<typeof Slot>,
  React.ComponentPropsWithoutRef<typeof Slot>
>(({ ...props }, ref) => {
  const { error, formItemId, formDescriptionId, formMessageId } =
    useFormField();

  return (
    <Slot
      ref={ref}
      id={formItemId}
      aria-describedby={
        !error
          ? `${formDescriptionId}`
          : `${formDescriptionId} ${formMessageId}`
      }
      aria-invalid={!!error}
      {...props}
    />
  );
});
FormControl.displayName = 'FormControl';

const FormDescription = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(({ className, ...props }, ref) => {
  const { formDescriptionId } = useFormField();

  return (
    <p
      ref={ref}
      id={formDescriptionId}
      className={cn('text-[0.8rem] text-muted-foreground', className)}
      {...props}
    />
  );
});
FormDescription.displayName = 'FormDescription';

const FormMessage = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(({ className, children, ...props }, ref) => {
  const { error, formMessageId } = useFormField();
  const body = error ? String(error?.message ?? '') : children;

  if (!body) {
    return null;
  }

  return (
    <p
      ref={ref}
      id={formMessageId}
      className={cn('text-[0.8rem] font-medium text-destructive', className)}
      {...props}
    >
      {body}
    </p>
  );
});
FormMessage.displayName = 'FormMessage';

export {
  useFormField,
  Form,
  FormItem,
  FormLabel,
  FormControl,
  FormDescription,
  FormMessage,
  FormField,
};
