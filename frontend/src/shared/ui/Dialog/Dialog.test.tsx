import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Button } from '../Button/Button';
import { Dialog } from './Dialog';

function DeleteDialog({ onConfirm = vi.fn() }: { onConfirm?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Delete solve</Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Delete this solve?"
        description="This cannot be undone."
        actions={
          <>
            <Button kind="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button kind="destructive" onClick={onConfirm}>
              Delete
            </Button>
          </>
        }
      />
    </>
  );
}

describe('Dialog', () => {
  it('opens as a modal named by its title and described by its description', async () => {
    render(<DeleteDialog />);

    await userEvent.click(screen.getByRole('button', { name: 'Delete solve' }));

    const dialog = screen.getByRole('dialog', { name: 'Delete this solve?' });
    expect(dialog).toHaveAttribute('open');
    expect(dialog).toHaveAccessibleDescription('This cannot be undone.');
  });

  it('renders nothing inside while closed', () => {
    render(<DeleteDialog />);

    expect(screen.queryByRole('heading', { name: 'Delete this solve?' })).not.toBeInTheDocument();
  });

  it('gives the focus to the control that asks for it', async () => {
    const dialog = (open: boolean) => (
      <Dialog
        open={open}
        onClose={() => {}}
        title="Delete Evenings?"
        actions={
          <>
            <Button kind="destructive">Delete session</Button>
            <Button data-autofocus kind="secondary">
              Cancel
            </Button>
          </>
        }
      />
    );
    const { rerender } = render(dialog(false));

    rerender(dialog(true));

    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
  });

  it('has a close button only as a sheet', async () => {
    const onClose = vi.fn();
    const { rerender } = render(<Dialog open onClose={onClose} title="Sessions" />);
    expect(screen.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument();

    rerender(<Dialog open sheet onClose={onClose} title="Sessions" />);
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(onClose).toHaveBeenCalledOnce();
  });

  it('can name a close button, which comes after the actions', async () => {
    const onClose = vi.fn();
    render(
      <Dialog
        open
        onClose={onClose}
        closeLabel="Stay here"
        title="One solve is not saved"
        actions={<Button>Save and leave</Button>}
      />,
    );

    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Save and leave' })).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Stay here' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');

    expect(onClose).toHaveBeenCalledOnce();
  });

  it('asks the parent to close on Escape instead of closing itself', () => {
    const onClose = vi.fn();
    render(<Dialog open onClose={onClose} title="Settings" />);

    const dialog = screen.getByRole('dialog', { name: 'Settings' });
    const cancel = new Event('cancel', { cancelable: true });
    fireEvent(dialog, cancel);

    expect(onClose).toHaveBeenCalledOnce();
    expect(cancel.defaultPrevented).toBe(true);
    expect(dialog).toHaveAttribute('open');
  });

  it('closes on a click on the backdrop but not inside the dialog', () => {
    const onClose = vi.fn();
    render(<Dialog open onClose={onClose} title="Settings" description="Choose." />);
    const dialog = screen.getByRole('dialog', { name: 'Settings' });
    dialog.getBoundingClientRect = () => new DOMRect(100, 100, 400, 200);

    fireEvent.mouseDown(dialog, { clientX: 200, clientY: 150 });
    fireEvent.click(dialog, { clientX: 200, clientY: 150 });
    fireEvent.mouseDown(screen.getByText('Choose.'), { clientX: 200, clientY: 150 });
    fireEvent.click(screen.getByText('Choose.'), { clientX: 200, clientY: 150 });
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.mouseDown(dialog, { clientX: 20, clientY: 20 });
    fireEvent.click(dialog, { clientX: 20, clientY: 20 });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('stays open when a press inside the dialog is released on the backdrop', () => {
    const onClose = vi.fn();
    render(<Dialog open onClose={onClose} title="Settings" description="Choose." />);
    const dialog = screen.getByRole('dialog', { name: 'Settings' });
    dialog.getBoundingClientRect = () => new DOMRect(100, 100, 400, 200);

    fireEvent.mouseDown(screen.getByText('Choose.'), { clientX: 200, clientY: 150 });
    fireEvent.click(dialog, { clientX: 20, clientY: 20 });

    expect(onClose).not.toHaveBeenCalled();
  });

  it('asks the parent to close when the dialog closes natively', () => {
    const onClose = vi.fn();
    render(<Dialog open onClose={onClose} title="Settings" />);

    screen.getByRole<HTMLDialogElement>('dialog', { name: 'Settings' }).close();

    expect(onClose).toHaveBeenCalledOnce();
  });

  it('does not report its own close back to the parent', () => {
    const onClose = vi.fn();
    const { rerender } = render(<Dialog open onClose={onClose} title="Settings" />);

    rerender(<Dialog open={false} onClose={onClose} title="Settings" />);

    expect(onClose).not.toHaveBeenCalled();
  });

  it('keeps its content, also what was typed, until it has faded out', async () => {
    class FakeTransition {
      finish = () => {};
      finished = new Promise<void>((resolve) => {
        this.finish = resolve;
      });
    }
    const fade = new FakeTransition();
    vi.stubGlobal('CSSTransition', FakeTransition);
    const dialog = (open: boolean) => (
      <Dialog open={open} onClose={vi.fn()} title={open ? 'Rename Evenings' : ''}>
        {open && <input aria-label="Name" defaultValue="Evenings" />}
      </Dialog>
    );
    const { container, rerender } = render(dialog(true));
    const element = container.querySelector('dialog') as HTMLDialogElement;
    element.getAnimations = () => [fade as unknown as Animation];
    await userEvent.type(screen.getByLabelText('Name'), ' and mornings');

    rerender(dialog(false));

    expect(element).toHaveTextContent('Rename Evenings');
    expect(element.querySelector('input')).toHaveValue('Evenings and mornings');

    await act(async () => fade.finish());
    expect(element).toBeEmptyDOMElement();
    vi.unstubAllGlobals();
  });

  it('shows an explicit status', () => {
    render(
      <Dialog
        open
        onClose={vi.fn()}
        title="Delete this solve?"
        status={{ tone: 'error', message: 'This action could not be completed.' }}
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('This action could not be completed.');
  });
});
