import { ButtonLink } from '@/components/ui/button';

export default function NoSuchSchool() {
  return (
    <div style={{ display: 'grid', gap: 16, justifyItems: 'start' }}>
      <h1>That school is not here</h1>
      <p className="muted">The owner may have deleted their account.</p>
      <ButtonLink href="/">See the list</ButtonLink>
    </div>
  );
}
