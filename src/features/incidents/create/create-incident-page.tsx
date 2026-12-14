import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, CircleAlert, Lock } from 'lucide-react';
import { useCallback, useEffect, useRef, type FormEvent } from 'react';
import { useForm, useWatch, type SubmitErrorHandler, type SubmitHandler } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { getErrorMessage, isApiError } from '@/api/errors';
import { Button, buttonClasses, focusRing } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Field, FieldError, Input, Select, Textarea } from '@/components/ui/form-controls';
import { INCIDENT_FIELD_LIMITS, INCIDENT_SEVERITIES, INCIDENT_STATUSES } from '@/domain/incident';
import { useServices, useUsers } from '@/features/reference-data/queries';
import { usePermissions } from '@/features/session/session';
import { cn } from '@/lib/cn';
import { formatNumber } from '@/lib/format';
import { createId } from '@/lib/id';
import { CURRENT_USER } from '@/lib/session';
import { useCreateIncident } from '../api/mutations';
import { SeverityIcon } from '../components/badges';
import { SEVERITY_LABELS, STATUS_LABELS } from '../labels';
import {
  CREATE_INCIDENT_FIELDS,
  createIncidentFormSchema,
  EMPTY_CREATE_INCIDENT_FORM,
  SEVERITY_DESCRIPTIONS,
  type CreateIncidentFormOutput,
  type CreateIncidentFormValues,
} from './create-incident-form';

const { title: TITLE_LIMITS, description: DESCRIPTION_LIMITS } = INCIDENT_FIELD_LIMITS;

export function CreateIncidentPage() {
  const { search } = useLocation();
  const navigate = useNavigate();
  const services = useServices();
  const users = useUsers();
  const createIncident = useCreateIncident();
  const permissions = usePermissions();
  const errorSummaryRef = useRef<HTMLDivElement>(null);

  // One idempotency key per distinct payload: resubmitting the same data
  // after a failure reuses the key, so the server can't create it twice.
  const attempt = useRef<{ payload: string; key: string } | null>(null);
  // Set synchronously, so a double click can't slip a second submit in
  // before React re-renders with the pending state.
  const isSubmitting = useRef(false);

  const {
    register,
    handleSubmit,
    setError,
    setFocus,
    control,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(createIncidentFormSchema),
    defaultValues: EMPTY_CREATE_INCIDENT_FORM,
    // React Hook Form focuses fields in registration order, which isn't the
    // order on screen here. Focus is handled below in visual order instead.
    shouldFocusError: false,
  });

  /** Focuses the first field, in on-screen order, that `isInvalid` accepts. */
  const focusFirstInvalid = useCallback(
    (isInvalid: (field: (typeof CREATE_INCIDENT_FIELDS)[number]) => boolean) => {
      const first = CREATE_INCIDENT_FIELDS.find(isInvalid);
      if (first) setFocus(first);
      return first;
    },
    [setFocus],
  );

  const submitValid: SubmitHandler<CreateIncidentFormOutput> = (input) => {
    if (isSubmitting.current) return;
    isSubmitting.current = true;
    const payload = JSON.stringify(input);
    if (attempt.current?.payload !== payload) attempt.current = { payload, key: createId() };

    createIncident.mutate(
      { input, idempotencyKey: attempt.current.key },
      {
        onSuccess: (incident) => {
          toast.success(`${incident.id} created`, { description: incident.title });
          void navigate({ pathname: `/incidents/${incident.id}`, search });
        },
        onError: (error) => {
          const fieldErrors = isApiError(error) ? error.fieldErrors : undefined;
          for (const field of CREATE_INCIDENT_FIELDS) {
            const message = fieldErrors?.[field]?.[0];
            if (message) setError(field, { type: 'server', message });
          }
        },
        onSettled: () => {
          isSubmitting.current = false;
        },
      },
    );
  };

  const submitInvalid: SubmitErrorHandler<CreateIncidentFormValues> = (invalidFields) =>
    focusFirstInvalid((field) => Boolean(invalidFields[field]));

  // handleSubmit is called inside the event rather than during render, so the
  // handlers above (which use refs) only ever run in response to a submit.
  const onSubmit = (event: FormEvent<HTMLFormElement>) => handleSubmit(submitValid, submitInvalid)(event);

  // After a failed submit, move focus to the first field the server rejected,
  // or to the error summary. This runs after render because the inputs are
  // disabled while the request is pending and can't take focus until then.
  const { isError, error: submitError, submittedAt } = createIncident;
  useEffect(() => {
    if (!isError) return;
    const fieldErrors = isApiError(submitError) ? submitError.fieldErrors : undefined;
    if (!focusFirstInvalid((field) => Boolean(fieldErrors?.[field]?.length))) errorSummaryRef.current?.focus();
  }, [isError, submitError, submittedAt, focusFirstInvalid]);

  const listLink = { pathname: '/incidents', search };
  const titleLength = useWatch({ control, name: 'title' }).length;
  const descriptionLength = useWatch({ control, name: 'description' }).length;
  const showServerError = isError && !(isApiError(submitError) && submitError.fieldErrors);
  const backLink = (
    <Link to={listLink} className={cn('inline-flex items-center gap-1.5 rounded-sm text-sm text-muted-foreground hover:text-foreground', focusRing)}>
      <ArrowLeft className="size-4" aria-hidden />
      Back to incidents
    </Link>
  );

  if (permissions.role && !permissions.canCreate) {
    return (
      <div className="mx-auto max-w-2xl">
        <title>New incident | Plain Sight Ops</title>
        {backLink}
        <h1 className="mt-3 text-2xl font-medium tracking-tight text-foreground">New incident</h1>
        <div className="mt-6 rounded-lg border bg-card">
          <EmptyState icon={Lock} title="Your role can't report incidents">
            Viewers can look at incidents but not create them. Ask a responder or an admin to report it.
          </EmptyState>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      <title>New incident | Plain Sight Ops</title>
      {backLink}
      <h1 className="mt-3 text-2xl font-medium tracking-tight text-foreground">New incident</h1>
      <p className="mt-1 text-sm text-muted-foreground">All fields are required unless marked optional.</p>

      {showServerError && (
        <div
          ref={errorSummaryRef}
          tabIndex={-1}
          className="mt-6 flex gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-error"
        >
          <CircleAlert className="size-5 shrink-0 text-error" aria-hidden />
          <div>
            <h2 className="font-medium">Couldn&apos;t create the incident</h2>
            <p className="mt-1">{getErrorMessage(submitError)} Your answers are still here.</p>
          </div>
        </div>
      )}

      <form onSubmit={(event) => void onSubmit(event)} noValidate className="mt-6 rounded-lg border bg-card p-6">
        <fieldset disabled={createIncident.isPending} className="space-y-6">
          <legend className="sr-only">Incident details</legend>

          <Field
            id="title"
            label="Title"
            hint={`A short summary of what's wrong. ${formatNumber(titleLength)} of ${TITLE_LIMITS.max} characters.`}
            error={errors.title?.message}
            required
          >
            {(control) => <Input {...control} {...register('title')} maxLength={TITLE_LIMITS.max} />}
          </Field>

          <Field
            id="description"
            label="Description"
            hint={`Impact, how it was detected and what's known so far. ${formatNumber(descriptionLength)} of ${formatNumber(DESCRIPTION_LIMITS.max)} characters.`}
            error={errors.description?.message}
            required
          >
            {(control) => (
              <Textarea {...control} {...register('description')} rows={5} maxLength={DESCRIPTION_LIMITS.max} />
            )}
          </Field>

          <fieldset aria-describedby={errors.severity ? 'severity-error' : undefined}>
            <legend className="text-sm font-medium text-foreground">Severity</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {INCIDENT_SEVERITIES.map((severity) => (
                <label
                  key={severity}
                  className="flex cursor-pointer gap-3 rounded-md border p-3 hover:bg-muted has-checked:border-foreground has-checked:bg-muted"
                >
                  <input
                    type="radio"
                    value={severity}
                    {...register('severity')}
                    className={cn('mt-0.5 size-4 accent-primary', focusRing)}
                  />
                  <span>
                    <span className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                      <SeverityIcon severity={severity} className="size-4" />
                      {SEVERITY_LABELS[severity]}
                    </span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">{SEVERITY_DESCRIPTIONS[severity]}</span>
                  </span>
                </label>
              ))}
            </div>
            <FieldError id="severity-error">{errors.severity?.message}</FieldError>
          </fieldset>

          <div className="grid gap-6 sm:grid-cols-2">
            <Field id="service" label="Service" error={errors.service?.message} required>
              {(control) => (
                <Select {...control} {...register('service')}>
                  <option value="">{services.isPending ? 'Loading services...' : 'Select a service'}</option>
                  {services.data?.map((service) => (
                    <option key={service} value={service}>
                      {service}
                    </option>
                  ))}
                </Select>
              )}
            </Field>

            <Field
              id="status"
              label="Initial status"
              hint="Most new incidents start as Triggered."
              error={errors.status?.message}
              required
            >
              {(control) => (
                <Select {...control} {...register('status')}>
                  {INCIDENT_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {STATUS_LABELS[status]}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </div>

          <Field id="assigneeId" label="Assignee" error={errors.assigneeId?.message}>
            {(control) => (
              <Select {...control} {...register('assigneeId')}>
                <option value="">Unassigned</option>
                {users.data?.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.id === CURRENT_USER.id ? `${user.name} (you)` : user.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>

          {(services.isError || users.isError) && (
            <p className="text-sm text-error">
              Couldn&apos;t load {services.isError ? 'services' : 'people'}. Reload the page to try again.
            </p>
          )}
        </fieldset>

        <div className="mt-8 flex flex-col-reverse gap-3 border-t pt-6 sm:flex-row sm:items-center sm:justify-end">
          {createIncident.isPaused && (
            <p className="text-xs text-muted-foreground sm:mr-auto">
              You&apos;re offline. The incident will be created when the connection is back.
            </p>
          )}
          <Link to={listLink} className={buttonClasses({ className: 'justify-center' })}>
            Cancel
          </Link>
          <Button type="submit" variant="primary" isLoading={createIncident.isPending} className="justify-center">
            {createIncident.isPaused ? 'Waiting for connection' : createIncident.isPending ? 'Creating incident' : 'Create incident'}
          </Button>
        </div>
      </form>
    </div>
  );
}
