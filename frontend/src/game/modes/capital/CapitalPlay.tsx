import type { ReactNode } from 'react';
import { countryName } from '../../../data/load';
import type { Country } from '../../../data/types';
import CountryFlag from '../../../flags/CountryFlag';
import MultipleChoice from '../../choice/MultipleChoice';
import TypedAnswer from '../../typing/TypedAnswer';
import { nameStyle } from '../../nameStyle';
import type { PlayProps } from '../types';
import { typedOtherCity } from '../../typing/names';
import { capitalOf, capitalsText, typedCapital } from './capitals';

/**
 * One capital question: "What is the capital of <country>?", with four options or a
 * field to type it in.
 */
function CapitalPlay({ data, config, question, feedback, onAnswer, onTypedAnswer }: PlayProps) {
  const name = countryName(data, question.targetId);
  const target = data.countriesById.get(question.targetId);
  const capitals = target ? capitalsText(target) : '';
  // Plain capitals, no flags: a flag would tell whose capital an option is (ADR 0008).
  const options = (question.options ?? []).map((id) => ({ id, label: capitalOf(data, id) }));

  /** The typed city, when it counts for `country` without being its capital (ADR 0039). */
  const otherCityOf = (country: Country | undefined) =>
    country && feedback?.typed !== undefined ? typedOtherCity(country, feedback.typed) : undefined;

  let message: ReactNode = '';
  if (feedback?.correct) {
    // Say so, since the answer shown is another one.
    const otherCity = otherCityOf(target);
    message = `Correct! The capital of ${name} is ${capitals}.${
      otherCity ? ` ${otherCity} counts too.` : ''
    }`;
  } else if (feedback?.answer === '') {
    // Typed text that is no country's capital.
    message = `Not quite: the capital of ${name} is ${capitals}.`;
  } else if (feedback) {
    const other = data.countriesById.get(feedback.answer);
    // The one that was typed, when the country has several.
    const picked = other ? typedCapital(other, feedback.typed) : feedback.answer;
    const pickedCountry = countryName(data, feedback.answer);
    const otherCity = otherCityOf(other);
    message = (
      <>
        Not quite: {otherCity ? `${otherCity} counts for` : `${picked} is the capital of`}{' '}
        <CountryFlag data={data} id={feedback.answer} />
        {pickedCountry}. The capital of {name} is {capitals}.
      </>
    );
  }

  return (
    <div className="round-question capital">
      <p className="game-prompt">
        Name the capital of{' '}
        <strong style={nameStyle(name, { flag: true })}>
          <CountryFlag data={data} id={question.targetId} />
          {name}
        </strong>
      </p>
      {config.answerMethod === 'type' ? (
        <TypedAnswer
          label={`Capital of ${name}`}
          feedback={feedback}
          rightAnswer={capitalOf(data, question.targetId)}
          onAnswer={onTypedAnswer}
        />
      ) : (
        <MultipleChoice
          label={`Capital of ${name}`}
          options={options}
          correctId={question.targetId}
          chosenId={feedback?.answer}
          onChoose={onAnswer}
        />
      )}
      {/* Always rendered, so screen readers announce the feedback when it appears. */}
      <p className="game-feedback" role="status" data-correct={feedback?.correct}>
        {message}
      </p>
    </div>
  );
}

export default CapitalPlay;
