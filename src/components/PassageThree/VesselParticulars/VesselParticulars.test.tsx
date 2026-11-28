import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { VesselParticulars } from './VesselParticulars';
import { DEFAULT_VESSEL } from '../vessel';

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

function setup(vessel = DEFAULT_VESSEL) {
  const onApply = vi.fn();
  const user = userEvent.setup();
  render(
    <VesselParticulars
      vessel={vessel}
      onApply={onApply}
      saveUnavailable={false}
    />,
  );
  return {
    user,
    onApply,
    edit: screen.getByRole('button', { name: 'Edit particulars' }),
  };
}

describe('VesselParticulars', () => {
  it.each([false, true])(
    'discards canceled scout eligibility changes when active eligibility is %s',
    async (eligible) => {
      const vessel = {
        ...DEFAULT_VESSEL,
        state: { ...DEFAULT_VESSEL.state, scoutServiceLoan: eligible },
      };
      const { user, edit, onApply } = setup(vessel);
      await user.click(edit);
      const scout = screen.getByRole('checkbox', {
        name: 'Scout-service loan ship (referee assertion)',
      });
      expect(scout).toHaveProperty('checked', eligible);
      await user.click(scout);
      await user.click(screen.getByRole('button', { name: 'Cancel' }));
      await user.click(edit);
      expect(
        screen.getByRole('checkbox', {
          name: 'Scout-service loan ship (referee assertion)',
        }),
      ).toHaveProperty('checked', eligible);
      await user.selectOptions(
        screen.getByRole('combobox', { name: 'Jump rating' }),
        '2',
      );
      await user.click(
        screen.getByRole('button', { name: 'Apply particulars' }),
      );
      expect(onApply).toHaveBeenCalledWith(
        expect.objectContaining({
          state: {
            initialFuelTons: 60,
            ...(eligible ? { scoutServiceLoan: true } : {}),
          },
        }),
      );
    },
  );
  it('shows the active ship and opens a keyboard-accessible draft', async () => {
    const { user, edit, onApply } = setup();
    expect(screen.getByLabelText('Active vessel')).toHaveTextContent(
      '200 tons · Jump-3',
    );
    expect(screen.getByLabelText('Active vessel')).toHaveTextContent(
      '60/60 tons jump fuel',
    );
    expect(screen.queryByRole('form')).not.toBeInTheDocument();
    edit.focus();
    await user.keyboard('{Enter}');
    expect(
      screen.getByRole('spinbutton', { name: 'Displacement' }),
    ).toHaveFocus();
    expect(edit).toHaveAttribute('aria-expanded', 'true');
    await user.clear(screen.getByRole('spinbutton', { name: 'Displacement' }));
    await user.keyboard('{Escape}');
    await waitFor(() => expect(edit).toHaveFocus());
    expect(onApply).not.toHaveBeenCalled();
    await user.click(edit);
    expect(
      screen.getByRole('spinbutton', { name: 'Displacement' }),
    ).toHaveValue(200);
    await user.click(screen.getByRole('button', { name: 'Close particulars' }));
    expect(screen.queryByRole('form')).not.toBeInTheDocument();
  });

  it('applies valid inputs only on submit and restores focus', async () => {
    const { user, edit, onApply } = setup();
    await user.click(edit);
    const displacement = screen.getByRole('spinbutton', {
      name: 'Displacement',
    });
    await user.clear(displacement);
    await user.type(displacement, '100');
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Jump rating' }),
      '2',
    );
    const capacity = screen.getByRole('spinbutton', {
      name: 'Jump-fuel capacity',
    });
    await user.clear(capacity);
    await user.type(capacity, '27');
    const fuel = screen.getByRole('spinbutton', { name: 'Jump fuel aboard' });
    await user.clear(fuel);
    await user.type(fuel, '13');
    await user.click(
      screen.getByRole('checkbox', { name: 'Fuel scoops fitted' }),
    );
    await user.click(
      screen.getByRole('checkbox', { name: 'Streamlined hull' }),
    );
    expect(onApply).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Apply particulars' }));
    expect(onApply).toHaveBeenCalledWith({
      ship: {
        displacementTons: 100,
        jumpRating: 2,
        jumpFuelCapacityTons: 27,
        hasFuelScoops: false,
        streamlined: false,
      },
      state: { initialFuelTons: 13 },
    });
    await waitFor(() => expect(edit).toHaveFocus());
  });

  it('preserves blanks and invalid quantities, associates errors, and focuses the first error', async () => {
    const { user, edit, onApply } = setup();
    await user.click(edit);
    const displacement = screen.getByRole('spinbutton', {
      name: 'Displacement',
    });
    const capacity = screen.getByRole('spinbutton', {
      name: 'Jump-fuel capacity',
    });
    const fuel = screen.getByRole('spinbutton', { name: 'Jump fuel aboard' });
    await user.clear(displacement);
    await user.clear(capacity);
    await user.type(capacity, '40');
    await user.click(screen.getByRole('button', { name: 'Apply particulars' }));
    expect(displacement).toHaveValue(null);
    expect(displacement).toHaveAccessibleDescription(
      expect.stringContaining('100–5000 tons'),
    );
    await waitFor(() => expect(displacement).toHaveFocus());
    expect(fuel).toHaveValue(60);
    expect(fuel).toHaveAccessibleDescription(
      expect.stringContaining('Fuel aboard cannot exceed capacity'),
    );
    await user.type(displacement, '105');
    expect(displacement).toHaveAttribute('aria-invalid', 'true');
    await user.clear(displacement);
    await user.type(displacement, '200');
    await user.clear(capacity);
    await user.type(capacity, '200.5');
    expect(capacity).toHaveAttribute('aria-invalid', 'true');
    expect(capacity).toHaveValue(200.5);
    await user.clear(fuel);
    await user.type(fuel, '-1');
    expect(fuel).toHaveAttribute('aria-invalid', 'true');
    expect(onApply).not.toHaveBeenCalled();
  });

  it('cancels edits and restores demonstration particulars to the draft', async () => {
    const { user, edit, onApply } = setup();
    await user.click(edit);
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Jump rating' }),
      '1',
    );
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onApply).not.toHaveBeenCalled();
    await waitFor(() => expect(edit).toHaveFocus());
    await user.click(edit);
    expect(screen.getByRole('combobox', { name: 'Jump rating' })).toHaveValue(
      '3',
    );
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Jump rating' }),
      '6',
    );
    await user.click(
      screen.getByRole('button', { name: 'Restore demonstration ship' }),
    );
    expect(
      screen.getByText('Defaults restored to draft. Apply to use them.'),
    ).toBeVisible();
    expect(onApply).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Apply particulars' }));
    expect(onApply).toHaveBeenCalledWith(DEFAULT_VESSEL);
  });
  it('assesses operational particulars and applies the computer-limited jump', async () => {
    const { user, edit, onApply } = setup();
    await user.click(edit);
    await user.click(screen.getByLabelText('Assess operational particulars'));
    expect(screen.getByText(/Assessment: incomplete/)).toBeInTheDocument();
    expect(
      screen.getByRole('combobox', { name: 'Jump rating' }),
    ).toHaveDisplayValue('Unknown');
    await user.type(screen.getByLabelText('Jump drive letter'), 'A');
    await user.type(
      screen.getByLabelText('Maneuver drive letter (enter none if absent)'),
      'A',
    );
    await user.type(screen.getByLabelText('Power plant letter'), 'A');
    await user.type(screen.getByLabelText('Computer model'), '1');
    await user.type(
      screen.getByLabelText('Installed total tankage (tons)'),
      '80',
    );
    expect(screen.getByText(/Assessment: assessed/)).toBeInTheDocument();
    expect(
      screen.getByRole('combobox', { name: 'Jump rating' }),
    ).toHaveDisplayValue('Jump-1');
    await user.clear(screen.getByLabelText('Computer model'));
    expect(
      screen.getByRole('combobox', { name: 'Jump rating' }),
    ).toHaveDisplayValue('Unknown');
    await user.type(screen.getByLabelText('Computer model'), '1');
    await user.clear(screen.getByLabelText('Total fuel aboard'));
    await user.type(screen.getByLabelText('Total fuel aboard'), '75');
    await user.selectOptions(
      screen.getByLabelText('Ordinary operating weeks per jump'),
      '2',
    );
    await user.click(screen.getByRole('button', { name: 'Apply particulars' }));
    expect(onApply).toHaveBeenCalledWith(
      expect.objectContaining({
        state: { initialFuelTons: 75 },
        ship: expect.objectContaining({
          jumpRating: 1,
          powerPlan: { plantRating: 1, tankageTons: 80, weeksPerJump: 2 },
        }),
        design: expect.objectContaining({ jumpDrive: 'A', tankageTons: 80 }),
      }),
    );
  });

  it('rejects incomplete overrides even when catalog performance is available', async () => {
    const { user, edit, onApply } = setup();
    await user.click(edit);
    await user.click(screen.getByLabelText('Assess operational particulars'));
    for (const name of [
      'Jump drive letter',
      'Maneuver drive letter (enter none if absent)',
      'Power plant letter',
    ])
      await user.type(screen.getByLabelText(name), 'A');
    await user.type(screen.getByLabelText('Computer model'), '1');
    await user.type(
      screen.getByLabelText('Installed total tankage (tons)'),
      '80',
    );
    await user.type(screen.getByLabelText('Referee jump source'), 'Referee');
    await user.click(screen.getByRole('button', { name: 'Apply particulars' }));
    expect(onApply).not.toHaveBeenCalled();
    expect(screen.getByText(/Each referee override needs/)).toBeVisible();
    await user.type(
      screen.getByLabelText('Referee jump rating for unavailable data'),
      '2',
    );
    await user.click(screen.getByRole('button', { name: 'Apply particulars' }));
    expect(onApply).toHaveBeenCalledWith(
      expect.objectContaining({
        design: expect.objectContaining({
          manualPerformance: { jump: { rating: 2, provenance: 'Referee' } },
        }),
      }),
    );
  });

  it('prevents applying unavailable performance until a sourced referee override is provided', async () => {
    const { user, edit, onApply } = setup();
    await user.click(edit);
    await user.click(screen.getByLabelText('Assess operational particulars'));
    for (const name of [
      'Jump drive letter',
      'Maneuver drive letter (enter none if absent)',
      'Power plant letter',
    ])
      await user.type(screen.getByLabelText(name), 'B');
    await user.type(screen.getByLabelText('Computer model'), '2');
    await user.type(
      screen.getByLabelText('Installed total tankage (tons)'),
      '100',
    );
    expect(screen.getAllByText(/performance is unavailable/)).toHaveLength(3);
    await user.click(screen.getByRole('button', { name: 'Apply particulars' }));
    expect(onApply).not.toHaveBeenCalled();
    for (const kind of ['jump', 'maneuver', 'plant']) {
      await user.type(
        screen.getByLabelText(`Referee ${kind} rating for unavailable data`),
        '2',
      );
      await user.type(
        screen.getByLabelText(`Referee ${kind} source`),
        'Referee',
      );
    }
    expect(screen.getByText(/Assessment: custom/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Apply particulars' }));
    expect(onApply).toHaveBeenCalledWith(
      expect.objectContaining({
        ship: expect.objectContaining({ jumpRating: 2 }),
      }),
    );
  });
});
