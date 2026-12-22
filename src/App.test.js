import { render, screen } from '@testing-library/react';
import App from './App';

test('renders Smart Parking BMSIT Campus login screen', () => {
  render(<App />);
  const heading = screen.getByText(/Smart Parking – BMSIT Campus/i);
  expect(heading).toBeInTheDocument();
});
