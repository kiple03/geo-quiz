import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AnswerRecord } from '../engine/types';
import TypedAnswer from './TypedAnswer';

const record = (typed: string, correct: boolean): AnswerRecord => ({
  question: { targetId: 'NOR' },
  answer: correct ? 'NOR' : '',
  typed,
  correct,
  askedAt: 0,
  answeredAt: 0,
});

function renderField(feedback?: AnswerRecord) {
  const onAnswer = vi.fn();
  render(
    <TypedAnswer
      label="Capital of Norway"
      feedback={feedback}
      rightAnswer="Oslo"
      onAnswer={onAnswer}
    />,
  );
  return { onAnswer, field: screen.getByRole('textbox', { name: 'Capital of Norway' }) };
}

describe('TypedAnswer', () => {
  it('answers with Enter, once released', async () => {
    const user = userEvent.setup();
    const { onAnswer, field } = renderField();
    expect(field).toHaveAttribute('data-autofocus');
    await user.type(field, ' Oslo ');
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(onAnswer).not.toHaveBeenCalled();
    fireEvent.keyUp(field, { key: 'Enter' });
    expect(onAnswer).toHaveBeenCalledExactlyOnceWith(' Oslo ');
  });

  it('answers with the button', async () => {
    const user = userEvent.setup();
    const { onAnswer, field } = renderField();
    await user.type(field, 'Bergen');
    await user.click(screen.getByRole('button', { name: 'Answer' }));
    expect(onAnswer).toHaveBeenCalledExactlyOnceWith('Bergen');
  });

  it('ignores an empty field and an Enter released without being pressed here', async () => {
    const user = userEvent.setup();
    const { onAnswer, field } = renderField();
    await user.type(field, '   {Enter}');
    await user.click(screen.getByRole('button', { name: 'Answer' }));
    await user.type(field, 'Oslo');
    // E.g. the release of the Enter that pressed "Next question".
    fireEvent.keyUp(field, { key: 'Enter' });
    expect(onAnswer).not.toHaveBeenCalled();
  });

  it('keeps a right answer in the field, with no button and no correction', () => {
    const { field } = renderField(record('oslo', true));
    expect(field).toHaveValue('oslo');
    expect(field).toHaveAttribute('readonly');
    // Kept for its space, but hidden: not focusable, not read.
    expect(screen.getByRole('button', { name: 'Answer' })).toBeDisabled();
    expect(document.querySelector('.typed-answer--right')).toBeInTheDocument();
    expect(document.querySelector('.typed-answer-fix')).not.toBeInTheDocument();
  });

  it('strikes a wrong answer through and shows the right spelling under it', () => {
    const { field } = renderField(record('Olso', false));
    expect(field).toHaveValue('Olso');
    expect(document.querySelector('.typed-answer--wrong')).toBeInTheDocument();
    expect(document.querySelector('.typed-answer-fix')).toHaveTextContent('✓ Oslo');
  });
});
