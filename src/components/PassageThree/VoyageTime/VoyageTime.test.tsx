import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { VoyageTime } from './VoyageTime';

describe('VoyageTime', () => {
  it('shows unknowns, referee inputs, safety and nominal or actual jump time', async () => {
    const user = userEvent.setup();
    render(
      <VoyageTime
        visits={[
          { world: 'A', arrival: 0, departure: 0, transactions: [] },
          { world: 'B', arrival: 0, departure: 0, transactions: [] },
        ]}
        worldName={(id) => id}
      />,
    );
    await user.click(screen.getByText('Voyage time estimates'));
    expect(screen.getByText(/Known total: 168.00 h/)).toHaveTextContent(
      '6 unknown segments',
    );
    await user.type(screen.getByLabelText('Maneuver acceleration (G)'), '1');
    const first = screen.getByRole('group', { name: 'Visit 1: A' });
    await user.type(
      within(first).getByLabelText('World diameter (km)'),
      '12800',
    );
    await user.type(
      within(first).getByLabelText(
        'Jump departure distance from world centre (km)',
      ),
      '100',
    );
    expect(
      within(first).getByText(/inside recommended limit/),
    ).toBeInTheDocument();
    await user.type(
      within(first).getByLabelText(/Actual jump 1 duration/),
      '170',
    );
    expect(
      within(first).getByText('Jump 1: 170.00 h (actual)'),
    ).toBeInTheDocument();
  });
});
