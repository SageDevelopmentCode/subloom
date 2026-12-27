import { Frame } from '@/components/frame';
import { Message } from '@/components/message';

export default function NotFound() {
  return (
    <Frame>
      <Message title="Nothing here">
        <p>If someone sent you a link, open it again from the email.</p>
      </Message>
    </Frame>
  );
}
