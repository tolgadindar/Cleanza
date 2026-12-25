import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { namelessFirstMessage } from './voice_outbound_satisfaction_call';

describe('namelessFirstMessage', () => {
  it('leaves the agent its own opening when there is a name', () => {
    assert.equal(namelessFirstMessage({ customer_name: 'Ayşe', call_topic: 'usta başvurunuz' }), undefined);
  });

  it('drops the name and keeps the topic when the name is empty', () => {
    assert.equal(
      namelessFirstMessage({ customer_name: '', call_topic: 'usta başvurunuz' }),
      "Merhaba, ben Elif, Cleanza'nın yapay zekâ asistanıyım. usta başvurunuz hakkında bir dakikanızı alabilir miyim?",
    );
  });

  it('treats a whitespace-only name as no name', () => {
    const message = namelessFirstMessage({ customer_name: '   ', call_topic: ' Boya talebiniz ' });
    assert.equal(
      message,
      "Merhaba, ben Elif, Cleanza'nın yapay zekâ asistanıyım. Boya talebiniz hakkında bir dakikanızı alabilir miyim?",
    );
    assert.ok(!message?.includes('Merhaba ,'));
  });

  it('falls back to a topic-free question when there is no topic either', () => {
    assert.equal(
      namelessFirstMessage({ customer_name: '' }),
      "Merhaba, ben Elif, Cleanza'nın yapay zekâ asistanıyım. Bir dakikanızı alabilir miyim?",
    );
  });
});
