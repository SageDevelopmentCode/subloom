import { ButtonLink } from '@/components/ui/button';

export default function NoSuchReport() {
  return (
    <div style={{ display: 'grid', gap: 16, justifyItems: 'start' }}>
      <h1>That report is not here</h1>
      <p className="muted">One of them may have deleted their account.</p>
      <ButtonLink href="/">See the list</ButtonLink>
    </div>
  );
}
