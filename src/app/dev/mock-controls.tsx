/**
 * Development panel for the in-browser mock API. Loaded lazily and only when
 * mocks are enabled, so it never ships against a real backend.
 */
import * as Popover from '@radix-ui/react-popover';
import { useQueryClient } from '@tanstack/react-query';
import { FlaskConical, Siren } from 'lucide-react';
import { useId, useSyncExternalStore } from 'react';
import { Button, focusRing } from '@/components/ui/button';
import { Label, Select } from '@/components/ui/form-controls';
import { ROLES } from '@/domain/permissions';
import { ROLE_DESCRIPTIONS, ROLE_LABELS, sessionKeys } from '@/features/session/session';
import { cn } from '@/lib/cn';
import { configureMock, getMockSettings, setMockOffline, subscribeToMockSettings } from '@/mocks/settings';
import { pageCriticalIncident } from '@/mocks/simulator';

const LATENCY_PRESETS = [
  { value: 'none', label: 'None', latency: { min: 0, max: 0 } },
  { value: 'realistic', label: '200 to 1,200 ms', latency: { min: 200, max: 1200 } },
  { value: 'slow', label: '2 to 4 seconds', latency: { min: 2000, max: 4000 } },
] as const;

const RATE_PRESETS = [
  { value: 0, label: 'Off' },
  { value: 0.03, label: '3% of requests' },
  { value: 0.25, label: '25% of requests' },
  { value: 1, label: 'Every request' },
] as const;

function RateSelect({ label, value, onChange }: { label: string; value: number; onChange: (rate: number) => void }) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select id={id} value={value} onChange={(event) => onChange(Number(event.target.value))}>
        {RATE_PRESETS.map((preset) => (
          <option key={preset.value} value={preset.value}>
            {preset.label}
          </option>
        ))}
        {!RATE_PRESETS.some((preset) => preset.value === value) && <option value={value}>Custom</option>}
      </Select>
    </div>
  );
}

export function MockControls() {
  const settings = useSyncExternalStore(subscribeToMockSettings, getMockSettings);
  const queryClient = useQueryClient();
  const latencyId = useId();
  const roleId = useId();
  const latencyPreset = LATENCY_PRESETS.find(
    (preset) => preset.latency.min === settings.latency.min && preset.latency.max === settings.latency.max,
  );

  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <Button size="sm" variant="ghost" aria-label="Mock API controls">
          <FlaskConical className="size-4" aria-hidden />
          <span className="hidden sm:inline">Mock API</span>
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          className="z-30 w-72 space-y-4 rounded-lg border bg-popover p-4 text-foreground shadow-lg shadow-black/5 motion-safe:animate-fade-in"
        >
          <div>
            <h2 className="text-sm font-medium text-foreground">Mock API controls</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">For trying out roles and failure handling. Saved in this browser.</p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={roleId}>Your role</Label>
            <Select
              id={roleId}
              value={settings.role}
              aria-describedby={`${roleId}-hint`}
              onChange={(event) => {
                const role = ROLES.find((candidate) => candidate === event.target.value);
                if (!role) return;
                configureMock({ role });
                // The server decides what the role allows; ask it again.
                void queryClient.invalidateQueries({ queryKey: sessionKeys.session });
              }}
            >
              {ROLES.map((role) => (
                <option key={role} value={role}>
                  {ROLE_LABELS[role]}
                </option>
              ))}
            </Select>
            <p id={`${roleId}-hint`} className="text-xs text-muted-foreground">
              {ROLE_DESCRIPTIONS[settings.role]}
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={latencyId}>Response time</Label>
            <Select
              id={latencyId}
              value={latencyPreset?.value ?? 'custom'}
              onChange={(event) => {
                const preset = LATENCY_PRESETS.find((candidate) => candidate.value === event.target.value);
                if (preset) configureMock({ latency: preset.latency });
              }}
            >
              {LATENCY_PRESETS.map((preset) => (
                <option key={preset.value} value={preset.value}>
                  {preset.label}
                </option>
              ))}
              {!latencyPreset && <option value="custom">Custom</option>}
            </Select>
          </div>

          <RateSelect
            label="Server errors (500)"
            value={settings.failureRate}
            onChange={(failureRate) => configureMock({ failureRate })}
          />
          <RateSelect
            label="Edit conflicts (409)"
            value={settings.conflictRate}
            onChange={(conflictRate) => configureMock({ conflictRate })}
          />

          <label className="flex items-center gap-2.5 text-sm text-foreground">
            <input
              type="checkbox"
              checked={settings.simulateActivity}
              onChange={(event) => configureMock({ simulateActivity: event.target.checked })}
              className={cn('size-4 accent-primary', focusRing)}
            />
            Simulated teammates making changes
          </label>

          <label className="flex items-center gap-2.5 text-sm text-foreground">
            <input
              type="checkbox"
              checked={settings.offline}
              onChange={(event) => setMockOffline(event.target.checked)}
              className={cn('size-4 accent-primary', focusRing)}
            />
            No connection (offline)
          </label>

          <Button size="sm" className="w-full justify-center" onClick={() => pageCriticalIncident()}>
            <Siren className="size-4" aria-hidden />
            Page a critical incident
          </Button>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
