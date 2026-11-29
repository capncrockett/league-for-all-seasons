import { render, screen } from '@testing-library/react';
import { TeamAvatars } from './TeamAvatars';

describe('TeamAvatars', () => {
  it('sizes the avatar with width and height classes for its preset', () => {
    render(<TeamAvatars teamName="Big Ol' TDs" size="md" />);

    expect(screen.getByLabelText("Big Ol' TDs")).toHaveClass('w-8', 'h-8');
  });

  it('renders the larger desktop size at its true dimensions, not with a scale', () => {
    render(<TeamAvatars teamName="Big Ol' TDs" size="md" mdSize="lg" className="shrink-0" />);

    const avatar = screen.getByLabelText("Big Ol' TDs");
    expect(avatar).toHaveClass('w-8', 'h-8', 'md:w-10', 'md:h-10', 'shrink-0');
    expect(avatar.className).not.toMatch(/scale/);
    expect(avatar.querySelector('.rounded-full')).toHaveClass('md:w-10', 'md:h-10');
  });

  it('falls back to the team initial without an avatar image', () => {
    render(<TeamAvatars teamName="glaurung" size="sm" />);

    expect(screen.getByText('G')).toBeInTheDocument();
  });
});
