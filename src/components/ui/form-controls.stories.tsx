import type { Meta, StoryObj } from '@storybook/react-vite';
import { Field, Input, Select, Textarea } from './form-controls';

/**
 * Field ties a control to its label, hint and error through ids and
 * aria-describedby, and marks it aria-invalid when there's an error.
 */
const meta = {
  title: 'Primitives/Form field',
  component: Field,
  tags: ['autodocs'],
  args: { id: 'title', label: 'Title', required: true, children: () => null },
} satisfies Meta<typeof Field>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithHint: Story = {
  render: (args) => (
    <div className="max-w-md">
      <Field {...args} hint="A short summary of what's wrong. 0 of 120 characters.">
        {(control) => <Input {...control} />}
      </Field>
    </div>
  ),
};

export const WithError: Story = {
  render: (args) => (
    <div className="max-w-md">
      <Field {...args} error="Title must contain at least 5 characters.">
        {(control) => <Input {...control} defaultValue="Down" />}
      </Field>
    </div>
  ),
};

export const Optional: Story = {
  args: { id: 'assignee', label: 'Assignee', required: false },
  render: (args) => (
    <div className="max-w-md">
      <Field {...args}>
        {(control) => (
          <Select {...control} defaultValue="">
            <option value="">Unassigned</option>
            <option value="usr-12">Maya Chen</option>
          </Select>
        )}
      </Field>
    </div>
  ),
};

export const LongText: Story = {
  args: { id: 'description', label: 'Description' },
  render: (args) => (
    <div className="max-w-md">
      <Field {...args} hint="Impact, how it was detected and what's known so far.">
        {(control) => <Textarea {...control} rows={4} />}
      </Field>
    </div>
  ),
};
