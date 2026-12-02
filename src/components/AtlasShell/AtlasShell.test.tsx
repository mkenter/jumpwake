import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { STARTER_CONTEXT, STARTER_KNOWLEDGE } from '../../data/starterAtlas';
import { projectAtlas, type KnowledgeId } from '../../engine/atlas';
import { AtlasShell } from './AtlasShell';

vi.mock('../AtlasNavigator', () => ({
  AtlasNavigator: ({
    onSelect,
    onFailure,
  }: {
    onSelect: (id: KnowledgeId) => void;
    onFailure: (error: Error) => void;
  }) => (
    <div>
      <button onClick={() => onSelect('world' as KnowledgeId)}>
        Pick world
      </button>
      <button onClick={() => onFailure(new Error('lost'))}>
        Lose graphics
      </button>
    </div>
  ),
}));
const view = projectAtlas(STARTER_KNOWLEDGE, STARTER_CONTEXT);

describe('AtlasShell', () => {
  it('provides access to legal notices from the atlas', () => {
    render(
      <AtlasShell
        view={view}
        initialLocation={STARTER_CONTEXT.initialLocation}
      />,
    );
    expect(
      screen.getByRole('link', { name: 'Legal & attribution' }),
    ).toHaveAttribute('href', '/legal.html');
  });
  it('shares selection, exposes unplaced details and follows relationships without changing location', () => {
    render(
      <AtlasShell
        view={view}
        initialLocation={STARTER_CONTEXT.initialLocation}
      />,
    );
    fireEvent.click(screen.getByText('Pick world'));
    expect(screen.getByRole('heading', { name: 'Haven' })).toHaveFocus();
    expect(screen.getByText(/10, 0, 0/)).toHaveTextContent('approximate');
    fireEvent.click(
      within(screen.getByRole('region', { name: 'Known places' })).getByRole(
        'button',
        { name: 'Lantern' },
      ),
    );
    expect(screen.getByRole('heading', { name: 'Lantern' })).toHaveFocus();
    expect(screen.getByText('Position unknown')).toBeInTheDocument();
    const inspector = screen.getByRole('region', { name: 'Lantern' });
    fireEvent.click(within(inspector).getByRole('button', { name: 'Haven' }));
    expect(screen.getByRole('heading', { name: 'Haven' })).toHaveFocus();
    expect(screen.getByText(/Declared location:/)).toHaveTextContent('Quay');
  });
  it('keeps selection and search usable after graphics failure', () => {
    render(
      <AtlasShell
        view={view}
        initialLocation={STARTER_CONTEXT.initialLocation}
      />,
    );
    fireEvent.click(screen.getByText('Pick world'));
    fireEvent.click(screen.getByText('Lose graphics'));
    expect(screen.getByRole('status')).toHaveTextContent(
      'Graphics unavailable',
    );
    expect(screen.getByRole('heading', { name: 'Haven' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Search the index'), {
      target: { value: 'Drift' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Drift' }));
    expect(screen.getByRole('heading', { name: 'Drift' })).toHaveFocus();
    expect(screen.getByText('Position unknown')).toBeInTheDocument();
    expect(screen.getByText(/Declared location:/)).toHaveTextContent('Quay');
  });
});
