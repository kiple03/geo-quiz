import type { ReactNode } from 'react';
import { countryName } from '../../../data/load';
import CountryFlag from '../../../flags/CountryFlag';
import { labelKey } from '../../choice/choices';
import MultipleChoice from '../../choice/MultipleChoice';
import { matchTypedCountry } from '../../typing/matchCountry';
import TypedAnswer from '../../typing/TypedAnswer';
import { capitalOf, capitalsText } from '../capital/capitals';
import { longName } from '../../longName';
import type { PlayProps } from '../types';

/**
 * One question: "Which country has the capital <capital>?", with four country names or
 * a field to type one in.
 */
function CapitalCountryPlay({
  data,
  config,
  question,
  feedback,
  onAnswer,
  onTypedAnswer,
}: PlayProps) {
  // The main capital: South Africa is asked as Pretoria (ADR 0009).
  const capital = capitalOf(data, question.targetId);
  const name = countryName(data, question.targetId);
  const target = data.countriesById.get(question.targetId);
  const capitals = target ? capitalsText(target) : capital;
  // All of them, also for the picked country: "Pretoria (also ...)" for South Africa.
  const pickedCountry = feedback && data.countriesById.get(feedback.answer);
  const pickedCapitals = pickedCountry ? capitalsText(pickedCountry) : '';
  // Plain names, no flags, as in the other multiple-choice modes (ADR 0009).
  const options = (question.options ?? []).map((id) => ({ id, label: countryName(data, id) }));

  // After answering, the flag gives nothing away (ADR 0008).
  const asked = (
    <>
      <CountryFlag data={data} id={question.targetId} />
      {name}
    </>
  );
  // A typed name of the other country with this capital counts (Norfolk Island for
  // Kingston, Palestine for Jerusalem): say so, since the answer shown is the asked country.
  const typedOther =
    feedback?.correct && feedback.typed !== undefined
      ? data.countriesById.get(matchTypedCountry(feedback.typed, question, data))
      : undefined;
  let message: ReactNode = '';
  if (feedback?.correct) {
    message = (
      <>
        Correct! The capital of {asked} is {capitals}.
        {typedOther && typedOther.id !== question.targetId && (
          <>
            {' '}
            {typedOther.capitals.some((other) => labelKey(other) === labelKey(capital))
              ? `It is also the capital of ${typedOther.name}.`
              : `${typedOther.name} counts too.`}
          </>
        )}
      </>
    );
  } else if (feedback && !pickedCapitals) {
    // Typed text that names no country, or one without a capital (Antarctica).
    message = (
      <>
        Not quite: {capital} is the capital of {asked}.
      </>
    );
  } else if (feedback) {
    message = (
      <>
        Not quite: the capital of <CountryFlag data={data} id={feedback.answer} />
        {countryName(data, feedback.answer)} is {pickedCapitals}. The capital of {asked} is{' '}
        {capitals}.
      </>
    );
  }

  return (
    <div className="round-question capital-country">
      <p className="game-prompt">
        {/* The mark in the name's line, so it never wraps alone under it. */}
        Which country has the capital <strong data-long={longName(capital)}>{capital}?</strong>
      </p>
      {config.answerMethod === 'type' ? (
        <TypedAnswer
          label={`Country with the capital ${capital}`}
          feedback={feedback}
          rightAnswer={name}
          onAnswer={onTypedAnswer}
        />
      ) : (
        <MultipleChoice
          label={`Country with the capital ${capital}`}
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

export default CapitalCountryPlay;
