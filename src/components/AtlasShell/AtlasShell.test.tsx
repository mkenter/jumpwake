import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { useEffect } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { STARTER_CONTEXT, STARTER_KNOWLEDGE } from '../../data/starterAtlas';
import { type KnowledgeId } from '../../engine/atlas';
import { AtlasShell } from './AtlasShell';
import type { AtlasNavigation } from '../AtlasScene';

const navigation = vi.hoisted(() => ({ focus: vi.fn(), reset: vi.fn() }));

vi.mock('../AtlasNavigator', () => ({
  AtlasNavigator: ({
    onSelect,
    onFailure,
    onReady,
  }: {
    onSelect: (id: KnowledgeId) => void;
    onFailure: (error: Error) => void;
    onReady: (navigation: AtlasNavigation | null, scene: null) => void;
  }) => {
    useEffect(() => {
      onReady(navigation as unknown as AtlasNavigation, null);
    }, [onReady]);
    return (
      <div>
        <button onClick={() => onSelect('world' as KnowledgeId)}>
          Pick world
        </button>
        <button onClick={() => onFailure(new Error('lost'))}>
          Lose graphics
        </button>
      </div>
    );
  },
}));

function openIndex() {
  const button = screen.getByRole('button', { name: 'Known places & search' });
  if (button.getAttribute('aria-expanded') === 'false') fireEvent.click(button);
}

function openInspector() {
  const button = screen.getByRole('button', { name: 'Inspect selection' });
  if (button.getAttribute('aria-expanded') === 'false') fireEvent.click(button);
}

describe('AtlasShell', () => {
  it('opens and dismisses overlays with predictable focus without changing location', () => {
    render(
      <AtlasShell knowledge={STARTER_KNOWLEDGE} context={STARTER_CONTEXT} />,
    );
    const indexButton = screen.getByRole('button', {
      name: 'Known places & search',
    });
    const inspectorButton = screen.getByRole('button', {
      name: 'Inspect selection',
    });
    expect(indexButton).toHaveAttribute('aria-expanded', 'false');
    expect(inspectorButton).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(indexButton);
    expect(screen.getByLabelText('Search the index')).toHaveFocus();
    expect(screen.getByRole('heading', { name: 'Quay' })).toBeInTheDocument();
    expect(inspectorButton).toHaveAttribute('aria-expanded', 'true');
    fireEvent.keyDown(screen.getByLabelText('Search the index'), {
      key: 'Escape',
    });
    expect(indexButton).toHaveFocus();
    expect(indexButton).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(indexButton);
    fireEvent.click(
      within(screen.getByRole('region', { name: 'Known places' })).getByRole(
        'button',
        { name: 'Lantern' },
      ),
    );
    expect(screen.getByRole('heading', { name: 'Lantern' })).toHaveFocus();
    expect(screen.getByText(/Declared location:/)).toHaveTextContent('Quay');
    fireEvent.keyDown(screen.getByRole('heading', { name: 'Lantern' }), {
      key: 'Escape',
    });
    expect(inspectorButton).toHaveFocus();
    expect(inspectorButton).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(inspectorButton);
    expect(screen.getByRole('heading', { name: 'Lantern' })).toHaveFocus();
  });
  it('offers disclosed local sources and keeps acquired survey content inspectable after departure', () => {
    render(
      <AtlasShell knowledge={STARTER_KNOWLEDGE} context={STARTER_CONTEXT} />,
    );
    openIndex();
    const local = screen.getByRole('region', { name: 'Local information' });
    expect(within(local).getByText(/station sign points/)).toBeInTheDocument();
    expect(within(local).getByText('Quay station sign')).toBeInTheDocument();
    expect(screen.queryByText(/temperate world/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Veil')).not.toBeInTheDocument();
    const consult = within(local).getByRole('button', {
      name: 'Consult Quay survey terminal',
    });
    consult.focus();
    fireEvent.click(consult);
    expect(
      within(local).getByRole('button', {
        name: 'Consulted Quay survey terminal',
      }),
    ).toBeDisabled();
    fireEvent.click(screen.getByText('Pick world'));
    const inspector = screen.getByRole('region', { name: 'Haven' });
    expect(
      within(inspector).getAllByText(/terminal survey describes Haven/).length,
    ).toBeGreaterThan(0);
    expect(
      within(inspector).getAllByText(/Quay survey terminal/).length,
    ).toBeGreaterThan(0);
    fireEvent.click(
      within(inspector).getByRole('button', {
        name: 'Set as declared location',
      }),
    );
    expect(
      within(local).queryByRole('button', { name: /survey terminal/i }),
    ).not.toBeInTheDocument();
    expect(
      within(inspector).getAllByText(/terminal survey describes Haven/).length,
    ).toBeGreaterThan(0);
  });
  it('does not expose a source offer until its source is known or at another location', () => {
    const context = {
      ...STARTER_CONTEXT,
      disclosures: (STARTER_CONTEXT.disclosures ?? []).filter(
        (item) => item.mode === 'consultation',
      ),
    };
    render(<AtlasShell knowledge={STARTER_KNOWLEDGE} context={context} />);
    expect(
      screen.queryByRole('button', { name: /survey terminal/i }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/temperate world/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Veil')).not.toBeInTheDocument();
  });
  it('does not change the local preview for undisclosed offers or their contents', () => {
    const { rerender } = render(
      <AtlasShell knowledge={STARTER_KNOWLEDGE} context={STARTER_CONTEXT} />,
    );
    openIndex();
    const local = screen.getByRole('region', { name: 'Local information' });
    const preview = local.textContent;
    const hidden = {
      id: 'hidden-offer',
      revision: '1',
      location: STARTER_CONTEXT.initialLocation,
      mode: 'consultation' as const,
      source: 'hidden-source',
      change: {
        sources: [{ id: 'hidden-source', description: 'Secret archive' }],
        observations: [
          {
            id: 'hidden-report',
            source: 'hidden-source',
            description: 'Veil is nearby',
          },
        ],
      },
    };
    rerender(
      <AtlasShell
        knowledge={STARTER_KNOWLEDGE}
        context={{
          ...STARTER_CONTEXT,
          disclosures: [...(STARTER_CONTEXT.disclosures ?? []), hidden],
        }}
      />,
    );
    expect(local.textContent).toBe(preview);
    expect(
      screen.queryByText(/Secret archive|Veil is nearby/),
    ).not.toBeInTheDocument();
  });
  it('provides access to legal notices from the atlas', () => {
    render(
      <AtlasShell knowledge={STARTER_KNOWLEDGE} context={STARTER_CONTEXT} />,
    );
    expect(
      screen.getByRole('link', { name: 'Legal & attribution' }),
    ).toHaveAttribute('href', '/legal.html');
  });
  it('shares selection, exposes unplaced details and follows relationships without changing location', () => {
    render(
      <AtlasShell knowledge={STARTER_KNOWLEDGE} context={STARTER_CONTEXT} />,
    );
    fireEvent.click(screen.getByText('Pick world'));
    expect(screen.getByRole('heading', { name: 'Haven' })).toHaveFocus();
    expect(screen.getAllByText(/10, 0, 0/)[0]).toHaveTextContent('approximate');
    openIndex();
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
  it('keeps relationship kinds and directions separate when headings collide', () => {
    const base = STARTER_KNOWLEDGE.relationships[0]!;
    const knowledge = {
      ...STARTER_KNOWLEDGE,
      relationships: [
        { ...base, id: 'incoming-kin', kind: 'kin' },
        {
          ...base,
          id: 'outgoing-kin',
          from: base.to,
          to: base.from,
          kind: 'kin (incoming)',
        },
        {
          ...base,
          id: 'outgoing-orbits',
          from: base.to,
          to: base.from,
          kind: 'orbits',
        },
        {
          ...base,
          id: 'outgoing-capital',
          from: base.to,
          to: base.from,
          kind: 'Orbits',
        },
      ],
    };
    render(<AtlasShell knowledge={knowledge} context={STARTER_CONTEXT} />);
    fireEvent.click(screen.getByText('Pick world'));
    const inspector = screen.getByRole('region', { name: 'Haven' });
    expect(
      within(inspector).getAllByRole('region', { name: 'kin (incoming)' }),
    ).toHaveLength(2);
    expect(
      within(inspector).getAllByRole('region', { name: 'Orbits' }),
    ).toHaveLength(2);
  });
  it('keeps selection and search usable after graphics failure', () => {
    render(
      <AtlasShell knowledge={STARTER_KNOWLEDGE} context={STARTER_CONTEXT} />,
    );
    fireEvent.click(screen.getByText('Pick world'));
    fireEvent.click(screen.getByText('Lose graphics'));
    expect(screen.getByRole('status')).toHaveTextContent(
      'Graphics unavailable',
    );
    expect(screen.getByRole('heading', { name: 'Haven' })).toBeInTheDocument();
    openIndex();
    fireEvent.change(screen.getByLabelText('Search the index'), {
      target: { value: 'Drift' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Drift' }));
    expect(screen.getByRole('heading', { name: 'Drift' })).toHaveFocus();
    expect(screen.getByText('Position unknown')).toBeInTheDocument();
    expect(screen.getByText(/Declared location:/)).toHaveTextContent('Quay');
  });
  it('declares selected and unlisted places and returns to the local context', () => {
    render(
      <AtlasShell knowledge={STARTER_KNOWLEDGE} context={STARTER_CONTEXT} />,
    );
    fireEvent.click(screen.getByText('Pick world'));
    expect(screen.getByText(/Declared location:/)).toHaveTextContent('Quay');
    fireEvent.click(
      screen.getByRole('button', { name: 'Set as declared location' }),
    );
    expect(screen.getByText(/Declared location:/)).toHaveTextContent('Haven');
    openIndex();
    fireEvent.click(
      within(screen.getByRole('region', { name: 'Known places' })).getByRole(
        'button',
        { name: 'Lantern' },
      ),
    );
    expect(screen.getByText(/Declared location:/)).toHaveTextContent('Haven');
    fireEvent.click(
      screen.getByRole('button', { name: 'Return to declared location' }),
    );
    expect(screen.getByRole('heading', { name: 'Haven' })).toHaveFocus();
    openIndex();
    fireEvent.change(screen.getByLabelText('Declare an unlisted place'), {
      target: { value: 'Veil' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Declare new place' }));
    expect(screen.getByText(/Declared location:/)).toHaveTextContent('Veil');
    expect(screen.getByRole('heading', { name: 'Veil' })).toHaveFocus();
    expect(screen.getByText('Position unknown')).toBeInTheDocument();
    expect(screen.getByText(/Local context:/)).toHaveTextContent(
      'Veil — position unknown',
    );
    fireEvent.click(screen.getByText('Pick world'));
    fireEvent.click(
      screen.getByRole('button', { name: 'Return to declared location' }),
    );
    expect(screen.getByRole('heading', { name: 'Veil' })).toHaveFocus();
  });
  it('acquires observations on declaration, retains them after leaving, and does not acquire on inspection', () => {
    const world = 'world' as KnowledgeId;
    const context = {
      ...STARTER_CONTEXT,
      disclosures: [
        {
          id: 'world-observation',
          revision: '1',
          location: world,
          mode: 'observation' as const,
          change: {
            sources: [{ id: 'local-eyes', description: 'Direct observation' }],
            observations: [
              {
                id: 'local-report',
                source: 'local-eyes',
                description: 'Seen on arrival',
              },
            ],
            claims: [
              {
                id: 'local-name',
                subject: world,
                field: 'name' as const,
                value: 'Newly seen',
                precision: 'exact' as const,
                evidence: ['local-report'],
              },
            ],
          },
        },
      ],
    };
    render(<AtlasShell knowledge={STARTER_KNOWLEDGE} context={context} />);
    fireEvent.click(screen.getByText('Pick world'));
    expect(screen.queryByText(/Seen on arrival/)).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: 'Set as declared location' }),
    );
    expect(screen.getAllByText(/Seen on arrival/)[0]).toHaveTextContent(
      'Direct observation',
    );
    openIndex();
    fireEvent.click(
      within(screen.getByRole('region', { name: 'Known places' })).getByRole(
        'button',
        { name: 'Quay' },
      ),
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Set as declared location' }),
    );
    fireEvent.click(screen.getByText('Pick world'));
    expect(screen.getAllByText(/Seen on arrival/)[0]).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: 'Set as declared location' }),
    );
    expect(screen.getAllByText(/Seen on arrival/)).toHaveLength(2);
  });
  it('focuses a location positioned by its declaration observation', () => {
    navigation.focus.mockClear();
    navigation.reset.mockClear();
    const moon = 'moon' as KnowledgeId;
    const context = {
      ...STARTER_CONTEXT,
      disclosures: [
        {
          id: 'moon-position',
          revision: '1',
          location: moon,
          mode: 'observation' as const,
          change: {
            claims: [
              {
                id: 'observed-moon-position',
                subject: moon,
                field: 'position' as const,
                value: [11, 0, 0] as const,
                precision: 'exact' as const,
                evidence: ['survey-record'],
              },
            ],
          },
        },
      ],
    };
    render(<AtlasShell knowledge={STARTER_KNOWLEDGE} context={context} />);
    openIndex();
    fireEvent.click(
      within(screen.getByRole('region', { name: 'Known places' })).getByRole(
        'button',
        { name: 'Lantern' },
      ),
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Set as declared location' }),
    );
    expect(navigation.focus).toHaveBeenCalledWith(moon);
    expect(navigation.reset).not.toHaveBeenCalled();
  });
});

describe('report entry and evidence', () => {
  it.each(['name', 'kind'])(
    'rejects non-text values for %s before recording',
    (field) => {
      render(
        <AtlasShell knowledge={STARTER_KNOWLEDGE} context={STARTER_CONTEXT} />,
      );
      openIndex();
      fireEvent.click(screen.getByText('Record a report'));
      fireEvent.change(screen.getByLabelText('Subject'), {
        target: { value: 'world' },
      });
      fireEvent.change(screen.getByLabelText('Source description'), {
        target: { value: 'A contact' },
      });
      fireEvent.change(screen.getByLabelText('Original report'), {
        target: { value: 'Original wording' },
      });
      fireEvent.change(screen.getByLabelText('Structured assertion'), {
        target: { value: 'property' },
      });
      fireEvent.change(screen.getByLabelText('Property'), {
        target: { value: field },
      });
      fireEvent.change(screen.getByLabelText('Value type'), {
        target: { value: 'boolean' },
      });
      fireEvent.change(screen.getByLabelText('Value'), {
        target: { value: 'true' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Record report' }));
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Name and kind properties require text values.',
      );
      expect(screen.queryByText('Original wording')).not.toBeInTheDocument();
      fireEvent.change(screen.getByLabelText('Value type'), {
        target: { value: 'text' },
      });
      fireEvent.change(screen.getByLabelText('Value', { exact: true }), {
        target: { value: 'New value' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Record report' }));
      expect(screen.getByRole('status')).toHaveTextContent('Report recorded');
    },
  );
  it('validates without changing knowledge and preserves a corrected report with its source', () => {
    render(
      <AtlasShell knowledge={STARTER_KNOWLEDGE} context={STARTER_CONTEXT} />,
    );
    openIndex();
    fireEvent.click(screen.getByText('Record a report'));
    fireEvent.click(screen.getByRole('button', { name: 'Record report' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Enter the original report',
    );
    openInspector();
    expect(screen.getByRole('heading', { name: 'Quay' })).toBeInTheDocument();
    openIndex();
    fireEvent.change(screen.getByLabelText('Subject'), {
      target: { value: 'world' },
    });
    fireEvent.change(screen.getByLabelText('Source description'), {
      target: { value: 'A contact' },
    });
    fireEvent.change(screen.getByLabelText('Original report'), {
      target: { value: '  They asked 1200.\nFirm price.  ' },
    });
    fireEvent.change(screen.getByLabelText('Date (optional)'), {
      target: { value: '1105-032' },
    });
    fireEvent.change(screen.getByLabelText('Structured assertion'), {
      target: { value: 'property' },
    });
    fireEvent.change(screen.getByLabelText('Property'), {
      target: { value: 'settlement price' },
    });
    fireEvent.change(screen.getByLabelText('Value type'), {
      target: { value: 'number' },
    });
    fireEvent.change(screen.getByLabelText('Value', { exact: true }), {
      target: { value: '1200' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Record report' }));
    expect(screen.getByRole('status')).toHaveTextContent('Report recorded');
    openInspector();
    let evidence = within(
      screen.getByRole('region', { name: 'Reports and evidence' }),
    );
    expect(evidence.getByText(/They asked 1200/).textContent).toBe(
      '  They asked 1200.\nFirm price.  ',
    );
    expect(evidence.getByText(/Source: A contact/)).toHaveTextContent(
      'secondhand',
    );
    expect(evidence.getByText(/Source: A contact/)).toHaveTextContent(
      '1105-032',
    );
    openIndex();
    fireEvent.change(screen.getByLabelText('Subject'), {
      target: { value: 'world' },
    });
    fireEvent.change(screen.getByLabelText('Source description'), {
      target: { value: 'Survey crew' },
    });
    fireEvent.change(screen.getByLabelText('Source type'), {
      target: { value: 'survey' },
    });
    fireEvent.change(screen.getByLabelText('Original report'), {
      target: { value: 'The price is 900.' },
    });
    fireEvent.change(screen.getByLabelText('Structured assertion'), {
      target: { value: 'property' },
    });
    fireEvent.change(screen.getByLabelText('Property'), {
      target: { value: 'settlement price' },
    });
    fireEvent.change(screen.getByLabelText('Value type'), {
      target: { value: 'number' },
    });
    fireEvent.change(screen.getByLabelText('Value', { exact: true }), {
      target: { value: '900' },
    });
    fireEvent.change(screen.getByLabelText('Evidence link'), {
      target: { value: 'correction' },
    });
    const target = screen.getByLabelText('Link to') as HTMLSelectElement;
    fireEvent.change(target, { target: { value: target.options[1]!.value } });
    fireEvent.click(screen.getByRole('button', { name: 'Record report' }));
    openInspector();
    evidence = within(
      screen.getByRole('region', { name: 'Reports and evidence' }),
    );
    expect(
      evidence.getByText(/They asked 1200/, { selector: 'p' }),
    ).toBeInTheDocument();
    expect(evidence.getByText('The price is 900.')).toBeInTheDocument();
    expect(
      evidence.getByText(/Corrects settlement price: 1200/),
    ).toBeInTheDocument();
    expect(evidence.getByText(/Source: Survey crew/)).toHaveTextContent(
      'survey',
    );
    expect(screen.getByText(/Declared location:/)).toHaveTextContent('Quay');
  });

  it('creates a distinct provisional namesake with an unknown position and an explicit identity link', () => {
    render(
      <AtlasShell knowledge={STARTER_KNOWLEDGE} context={STARTER_CONTEXT} />,
    );
    openIndex();
    fireEvent.click(screen.getByText('Record a report'));
    fireEvent.change(screen.getByLabelText('New subject name'), {
      target: { value: 'Haven' },
    });
    fireEvent.change(screen.getByLabelText('Source description'), {
      target: { value: 'My sighting' },
    });
    fireEvent.change(screen.getByLabelText('Source type'), {
      target: { value: 'firsthand' },
    });
    fireEvent.change(screen.getByLabelText('Original report'), {
      target: { value: 'Another Haven, position unknown.' },
    });
    fireEvent.change(screen.getByLabelText('Structured assertion'), {
      target: { value: 'position' },
    });
    fireEvent.change(screen.getByLabelText('Precision'), {
      target: { value: 'unknown' },
    });
    fireEvent.change(screen.getByLabelText('Evidence link'), {
      target: { value: 'identity' },
    });
    fireEvent.change(screen.getByLabelText('Link to'), {
      target: { value: 'world' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Record report' }));
    expect(
      screen.getByRole('button', { name: 'Haven (1)' }),
    ).toBeInTheDocument();
    openInspector();
    expect(
      screen.getByRole('heading', { name: 'Haven (2)' }),
    ).toBeInTheDocument();
    openInspector();
    const evidence = within(
      screen.getByRole('region', { name: 'Reports and evidence' }),
    );
    expect(evidence.getByText(/Source: My sighting/)).toHaveTextContent(
      'firsthand',
    );
    expect(evidence.getByText('position: Unknown')).toBeInTheDocument();
    expect(
      evidence.getByText('Possible identity: Haven (1)'),
    ).toBeInTheDocument();
  });
});

describe('evidence link validation', () => {
  it('rejects a false corroboration atomically and accepts it when values match', () => {
    render(
      <AtlasShell knowledge={STARTER_KNOWLEDGE} context={STARTER_CONTEXT} />,
    );
    openIndex();
    fireEvent.click(screen.getByText('Record a report'));
    fireEvent.change(screen.getByLabelText('Subject'), {
      target: { value: 'world' },
    });
    fireEvent.change(screen.getByLabelText('Source description'), {
      target: { value: 'Survey' },
    });
    fireEvent.change(screen.getByLabelText('Original report'), {
      target: { value: 'Survey position.' },
    });
    fireEvent.change(screen.getByLabelText('Structured assertion'), {
      target: { value: 'position' },
    });
    for (const [axis, coordinate] of [
      ['X', '11'],
      ['Y', '0'],
      ['Z', '0'],
    ])
      fireEvent.change(screen.getByLabelText(axis!), {
        target: { value: coordinate },
      });
    fireEvent.change(screen.getByLabelText('Evidence link'), {
      target: { value: 'corroboration' },
    });
    fireEvent.change(screen.getByLabelText('Link to'), {
      target: { value: 'position-world' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Record report' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Corroboration must support the same value',
    );
    expect(screen.getByLabelText('Original report')).toHaveValue(
      'Survey position.',
    );
    fireEvent.change(screen.getByLabelText('X'), { target: { value: '10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Record report' }));
    openInspector();
    const evidence = within(
      screen.getByRole('region', { name: 'Reports and evidence' }),
    );
    expect(evidence.getAllByText('Survey position.')).toHaveLength(1);
    expect(
      evidence.getByText(/Corroborates position: 10, 0, 0/),
    ).toHaveTextContent('Published survey');
  });
  it('references a known relationship in a text-only report', () => {
    render(
      <AtlasShell knowledge={STARTER_KNOWLEDGE} context={STARTER_CONTEXT} />,
    );
    openIndex();
    fireEvent.click(screen.getByText('Record a report'));
    fireEvent.change(screen.getByLabelText('Subject'), {
      target: { value: 'moon' },
    });
    fireEvent.change(screen.getByLabelText('Source description'), {
      target: { value: 'Astronomer' },
    });
    fireEvent.change(screen.getByLabelText('Original report'), {
      target: { value: 'The orbit is documented.' },
    });
    fireEvent.change(screen.getByLabelText('Evidence link'), {
      target: { value: 'reference' },
    });
    fireEvent.change(screen.getByLabelText('Record type'), {
      target: { value: 'relationship' },
    });
    fireEvent.change(screen.getByLabelText('Link to'), {
      target: { value: 'moon-orbits-world' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Record report' }));
    openInspector();
    const evidence = within(
      screen.getByRole('region', { name: 'Reports and evidence' }),
    );
    expect(
      evidence.getByText(/References Lantern orbits Haven/),
    ).toHaveTextContent('Published survey');
  });
});

describe('world profile presentation', () => {
  it('summarizes only recorded system bodies and keeps undisclosed names out of search', async () => {
    const { createGeneratedAtlas } = await import('../../data/generatedAtlas');
    const seed = Array.from({ length: 100 }, (_, i) => String(i)).find(
      (value) =>
        createGeneratedAtlas(value).system.places.some(
          (place) => place.kind === 'moon',
        ),
    )!;
    const { system, knowledge, context } = createGeneratedAtlas(seed);
    const star = system.places.find((place) => place.kind === 'star')!;
    const moon = system.places.find((place) => place.kind === 'moon')!;
    expect(moon).toBeDefined();
    render(<AtlasShell knowledge={knowledge} context={context} />);
    openIndex();
    const index = within(screen.getByRole('region', { name: 'Known places' }));
    expect(
      index.getByText(new RegExp(`Known system around ${star.name}`)),
    ).toBeInTheDocument();
    expect(index.queryByText(new RegExp(moon.name!))).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Search the index'), {
      target: { value: moon.name },
    });
    expect(index.getByText('No known places match.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Search the index'), {
      target: { value: '' },
    });
    fireEvent.click(
      index.getByRole('button', { name: 'Consult Local survey record' }),
    );
    expect(index.getByRole('button', { name: moon.name! })).toBeInTheDocument();
  });
  it('shows the generated survey compactly and retains evidence behind independent disclosures', async () => {
    const { createGeneratedAtlas } = await import('../../data/generatedAtlas');
    const { system, knowledge, context } = createGeneratedAtlas('13');
    render(<AtlasShell knowledge={knowledge} context={context} />);
    const worldName = system.places.find(
      (place) => place.id === system.mainWorld,
    )!.name!;
    const inspector = screen.getByRole('region', { name: worldName });
    const profile = within(inspector).getByRole('region', {
      name: 'World profile',
    });
    expect(
      within(profile).getByLabelText(
        'Starport: established, Class X — no starport',
      ),
    ).toHaveTextContent('X');
    expect(within(profile).getByText(/Gas giant:/)).toHaveTextContent(
      /established/,
    );
    const worldDetails = within(inspector)
      .getByText('World details')
      .closest('details')!;
    const reports = within(inspector)
      .getByText('Reports & sources')
      .closest('details')!;
    expect(worldDetails).not.toHaveAttribute('open');
    expect(reports).not.toHaveAttribute('open');
    fireEvent.click(within(inspector).getByText('World details'));
    expect(worldDetails).toHaveAttribute('open');
    expect(reports).not.toHaveAttribute('open');
    expect(
      within(worldDetails).getAllByText(/Public survey:/).length,
    ).toBeGreaterThan(0);
    fireEvent.click(within(inspector).getByText('Reports & sources'));
    expect(
      within(reports).getAllByText(`Public survey of ${worldName}.`).length,
    ).toBeGreaterThan(0);
  });

  it('does not present an untyped declared place as a world', () => {
    render(
      <AtlasShell knowledge={STARTER_KNOWLEDGE} context={STARTER_CONTEXT} />,
    );
    openIndex();
    fireEvent.change(screen.getByLabelText('Declare an unlisted place'), {
      target: { value: 'Uncharted' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Declare new place' }));
    openInspector();
    const inspector = screen.getByRole('region', { name: 'Uncharted' });
    expect(
      within(inspector).queryByRole('region', { name: 'World profile' }),
    ).not.toBeInTheDocument();
    expect(
      within(inspector).queryByText('World details'),
    ).not.toBeInTheDocument();
  });

  it('requires an explicit gas giant value before recording a report', () => {
    render(
      <AtlasShell knowledge={STARTER_KNOWLEDGE} context={STARTER_CONTEXT} />,
    );
    openIndex();
    fireEvent.click(screen.getByText('Record a report'));
    fireEvent.change(screen.getByLabelText('New subject name'), {
      target: { value: 'Uncharted' },
    });
    fireEvent.change(screen.getByLabelText('Source description'), {
      target: { value: 'Observer' },
    });
    fireEvent.change(screen.getByLabelText('Original report'), {
      target: { value: 'No giant was observed.' },
    });
    fireEvent.change(screen.getByLabelText('Structured assertion'), {
      target: { value: 'profile' },
    });
    fireEvent.change(screen.getByLabelText('Characteristic'), {
      target: { value: 'gasGiant' },
    });
    expect(screen.getByLabelText('Value', { exact: true })).toHaveValue('');
    fireEvent.click(screen.getByRole('button', { name: 'Record report' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Choose yes or no.');
    expect(
      screen.queryByRole('region', { name: 'Uncharted' }),
    ).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Value', { exact: true }), {
      target: { value: 'false' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Record report' }));
    openInspector();
    const inspector = screen.getByRole('region', { name: 'Uncharted' });
    expect(within(inspector).getByText(/Gas giant:/)).toHaveTextContent(
      'No (uncertain)',
    );
    fireEvent.click(within(inspector).getByText('World details'));
    expect(within(inspector).getByText('Absent')).toBeInTheDocument();
  });

  it('records partial canonical values, rejects invalid values and retains conflicting corrections across navigation', () => {
    render(
      <AtlasShell knowledge={STARTER_KNOWLEDGE} context={STARTER_CONTEXT} />,
    );
    openIndex();
    fireEvent.click(screen.getByText('Record a report'));
    fireEvent.change(screen.getByLabelText('New subject name'), {
      target: { value: 'Uncharted' },
    });
    fireEvent.change(screen.getByLabelText('Source description'), {
      target: { value: 'Traveller' },
    });
    fireEvent.change(screen.getByLabelText('Original report'), {
      target: { value: 'A small body.' },
    });
    fireEvent.change(screen.getByLabelText('Structured assertion'), {
      target: { value: 'profile' },
    });
    fireEvent.change(screen.getByLabelText('Characteristic'), {
      target: { value: 'size' },
    });
    fireEvent.change(screen.getByLabelText('Value', { exact: true }), {
      target: { value: '11' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Record report' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Size must be a whole number from 0 to 10',
    );
    fireEvent.change(screen.getByLabelText('Value', { exact: true }), {
      target: { value: '0' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Record report' }));
    openInspector();
    let inspector = screen.getByRole('region', { name: 'Uncharted' });
    expect(
      within(inspector).getByLabelText(
        'Size: uncertain, Rating 0 — small body or belt',
      ),
    ).toHaveTextContent('0');
    expect(
      within(inspector).getByLabelText('Atmosphere: unknown'),
    ).toHaveTextContent('?');
    openIndex();
    fireEvent.change(screen.getByLabelText('Subject'), {
      target: {
        value: Array.from(
          (screen.getByLabelText('Subject') as HTMLSelectElement).options,
        ).find((o) => o.text === 'Uncharted')!.value,
      },
    });
    fireEvent.change(screen.getByLabelText('Source description'), {
      target: { value: 'Surveyor' },
    });
    fireEvent.change(screen.getByLabelText('Source type'), {
      target: { value: 'survey' },
    });
    fireEvent.change(screen.getByLabelText('Original report'), {
      target: { value: 'A larger body.' },
    });
    fireEvent.change(screen.getByLabelText('Structured assertion'), {
      target: { value: 'profile' },
    });
    fireEvent.change(screen.getByLabelText('Characteristic'), {
      target: { value: 'size' },
    });
    fireEvent.change(screen.getByLabelText('Value', { exact: true }), {
      target: { value: '10' },
    });
    fireEvent.change(screen.getByLabelText('Evidence link'), {
      target: { value: 'correction' },
    });
    const target = screen.getByLabelText('Link to') as HTMLSelectElement;
    fireEvent.change(target, { target: { value: target.options[1]!.value } });
    fireEvent.click(screen.getByRole('button', { name: 'Record report' }));
    openInspector();
    expect(
      within(inspector).getByLabelText('Size: disputed'),
    ).toHaveTextContent('?');
    fireEvent.click(within(inspector).getByText('World details'));
    expect(
      within(inspector).getByText(/Traveller: A small body/, {
        selector: 'small',
      }),
    ).toBeInTheDocument();
    expect(
      within(inspector).getByText(/Surveyor: A larger body/),
    ).toBeInTheDocument();
    openIndex();
    fireEvent.click(
      within(screen.getByRole('region', { name: 'Known places' })).getByRole(
        'button',
        { name: 'Quay' },
      ),
    );
    openIndex();
    fireEvent.click(
      within(screen.getByRole('region', { name: 'Known places' })).getByRole(
        'button',
        { name: 'Uncharted' },
      ),
    );
    inspector = screen.getByRole('region', { name: 'Uncharted' });
    expect(
      within(inspector).getByLabelText('Size: disputed'),
    ).toBeInTheDocument();
    fireEvent.click(within(inspector).getByText('Reports & sources'));
    expect(within(inspector).getByText(/Corrects size: 0/)).toBeInTheDocument();
  });
});

it('keeps the entire player view unchanged when undisclosed offer contents differ', () => {
  const hidden = {
    id: 'hidden-profile',
    revision: '1',
    location: STARTER_CONTEXT.initialLocation,
    mode: 'consultation' as const,
    source: 'survey',
    change: {
      claims: [
        {
          id: 'hidden-size',
          subject: 'world' as KnowledgeId,
          field: 'size',
          value: 0,
          evidence: [],
        },
      ],
    },
  };
  const first = render(
    <AtlasShell
      knowledge={STARTER_KNOWLEDGE}
      context={{
        ...STARTER_CONTEXT,
        disclosures: [...(STARTER_CONTEXT.disclosures ?? []), hidden],
      }}
    />,
  );
  openIndex();
  expect(
    screen.getByRole('button', { name: 'Consult Starter survey' }),
  ).toBeInTheDocument();
  const before = first.container.innerHTML;
  first.rerender(
    <AtlasShell
      knowledge={STARTER_KNOWLEDGE}
      context={{
        ...STARTER_CONTEXT,
        disclosures: [
          ...(STARTER_CONTEXT.disclosures ?? []),
          {
            ...hidden,
            change: { claims: [{ ...hidden.change.claims[0]!, value: 10 }] },
          },
        ],
      }}
    />,
  );
  expect(first.container.innerHTML).toBe(before);
});

describe('durable commands', () => {
  it('publishes a declaration and its direct observation only after the same save succeeds', async () => {
    const moon = 'moon' as KnowledgeId;
    const context = {
      ...STARTER_CONTEXT,
      disclosures: [
        ...(STARTER_CONTEXT.disclosures ?? []),
        {
          id: 'arrival',
          revision: '1',
          location: moon,
          mode: 'observation' as const,
          change: {
            observations: [
              {
                id: 'arrival-report',
                source: 'survey',
                subject: moon,
                description: 'Arrival observation.',
              },
            ],
          },
        },
      ],
    };
    let finish!: () => void;
    const onCommit = vi.fn<
      (state: import('../../engine/atlas').DisclosureState) => Promise<void>
    >(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    render(
      <AtlasShell
        knowledge={STARTER_KNOWLEDGE}
        context={context}
        onCommit={onCommit}
      />,
    );
    openIndex();
    fireEvent.click(
      within(screen.getByRole('region', { name: 'Known places' })).getByRole(
        'button',
        { name: 'Lantern' },
      ),
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Set as declared location' }),
    );
    expect(screen.getByText(/Declared location:/)).toHaveTextContent('Quay');
    expect(screen.queryByText('Arrival observation.')).not.toBeInTheDocument();
    expect(onCommit).toHaveBeenCalledOnce();
    const proposed = onCommit.mock
      .calls[0]![0] as unknown as import('../../engine/atlas').DisclosureState;
    expect(proposed.location).toBe(moon);
    expect(
      proposed.knowledge.observations.some(
        (item) => item.id === 'arrival-report',
      ),
    ).toBe(true);
    expect(proposed.acquired).toContainEqual({ id: 'arrival', revision: '1' });
    await act(async () => {
      finish();
    });
    expect(screen.getByText(/Declared location:/)).toHaveTextContent('Lantern');
    expect(screen.getAllByText('Arrival observation.').length).toBeGreaterThan(
      0,
    );
  });
});
