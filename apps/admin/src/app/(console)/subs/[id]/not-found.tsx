import { ButtonLink } from '@/components/ui/button';

export default function NoSuchSub() {
  return (
    <div style={{ display: 'grid', gap: 16, justifyItems: 'start' }}>
      <h1>That sub is not here</h1>
      <p className="muted">They may have deleted their account.</p>
      <ButtonLink href="/">See the list</ButtonLink>
    </div>
  );
}
