import { render, screen } from '@testing-library/react'
import App from './App.tsx'

describe('App', () => {
  it('renders the setup placeholder', () => {
    render(<App />)
    expect(screen.getByText('Vocab SRS – setup complete')).toBeInTheDocument()
  })
})
