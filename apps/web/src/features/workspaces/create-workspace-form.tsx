import { useState } from 'react';
import { useNavigate } from 'react-router';
import { FormField } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useCreateWorkspace } from './workspace-queries';

export function CreateWorkspaceForm({ onDone }: { onDone?: () => void }) {
  const [name, setName] = useState('');
  const navigate = useNavigate();
  const create = useCreateWorkspace();

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        create.mutate(
          { name: name.trim() },
          {
            onSuccess: ({ id }) => {
              onDone?.();
              void navigate(`/w/${id}`);
            },
          },
        );
      }}
    >
      <FormField label="Workspace name">
        {(control) => (
          <Input
            {...control}
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={100}
            placeholder="Acme"
          />
        )}
      </FormField>
      <Button type="submit" disabled={!name.trim() || create.isPending}>
        Create workspace
      </Button>
    </form>
  );
}
