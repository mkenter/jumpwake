import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { AtlasView, Claim, KnowledgeId } from '../../../engine/atlas';
import { WorldProfile } from './WorldProfile';

const subject = 'world' as KnowledgeId;
const view: AtlasView = {
  subjects: [],
  relationships: [],
  sources: [],
  observations: [],
  evidenceLinks: [],
};
const claim = (field: string, value: Claim['value']): Claim => ({
  id: field,
  field,
  value,
  subject,
  evidence: [],
});

describe('WorldProfile', () => {
  it.each([
    ['atmosphere', 13, 'dense atmosphere, breathable at high elevations'],
    ['atmosphere', 14, 'ellipsoid-world atmosphere'],
    ['atmosphere', 15, 'thin atmosphere, breathable at low elevations'],
    ['government', 14, 'religious autocracy'],
    ['government', 15, 'totalitarian oligarchy'],
  ])('interprets acquired %s rating %i', (field, rating, meaning) => {
    render(<WorldProfile claims={[claim(field, rating)]} view={view} />);
    expect(screen.getAllByText(new RegExp(meaning)).length).toBeGreaterThan(0);
    expect(screen.queryByText(/unclassified/)).not.toBeInTheDocument();
  });

  it('exposes compact slots as named images and distinguishes absent gas giants', () => {
    render(
      <WorldProfile
        claims={[claim('size', 0), claim('gasGiant', false)]}
        view={view}
      />,
    );
    const profile = screen.getByRole('region', { name: 'World profile' });
    expect(
      within(profile).getByRole('img', {
        name: 'Size: uncertain, Rating 0 — small body or belt',
      }),
    ).toHaveTextContent('0');
    expect(
      within(profile).getByRole('img', { name: 'Atmosphere: unknown' }),
    ).toHaveTextContent('?');
    expect(within(profile).getByText(/Gas giant:/)).toHaveTextContent(
      'No (uncertain)',
    );
    expect(screen.getByText('Absent')).toBeInTheDocument();
  });
});
