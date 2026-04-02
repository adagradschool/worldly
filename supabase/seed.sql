delete from public.lenspacks
where owner_user_id is null
  and slug in (
    'planning-sanity-check',
    'decision-hygiene',
    'energy-check-in'
  );

insert into public.lenspacks (
  owner_user_id,
  visibility,
  slug,
  name,
  source_label,
  description,
  version,
  content_json
)
values
  (
    null,
    'public',
    'planning-sanity-check',
    'Planning sanity check',
    'Worldly',
    'Use this when turning notes into a short, believable plan.',
    '1',
    jsonb_build_object(
      'when_to_apply', jsonb_build_array('planning', 'today'),
      'questions_to_ask', jsonb_build_array(
        'What actually matters today?',
        'What can wait without harm?',
        'What is small enough to trust?'
      ),
      'biases_to_check', jsonb_build_array(
        'overplanning',
        'wishful thinking',
        'hiding hard choices in long lists'
      ),
      'anti_patterns', jsonb_build_array(
        'turning optional work into fake promises',
        'making a plan that depends on perfect energy'
      ),
      'output_template', jsonb_build_object(
        'sections', jsonb_build_array('main', 'maybe', 'not_today')
      )
    )
  ),
  (
    null,
    'public',
    'decision-hygiene',
    'Decision hygiene',
    'Worldly',
    'Use this when the user wants help thinking clearly before choosing.',
    '1',
    jsonb_build_object(
      'when_to_apply', jsonb_build_array('decision', 'tradeoff'),
      'questions_to_ask', jsonb_build_array(
        'What facts do we know?',
        'What are we guessing?',
        'What would change the answer?'
      ),
      'biases_to_check', jsonb_build_array(
        'confirmation bias',
        'loss aversion',
        'emotional reasoning'
      ),
      'anti_patterns', jsonb_build_array(
        'pretending a guess is a fact',
        'using urgency to dodge tradeoffs'
      ),
      'output_template', jsonb_build_object(
        'sections', jsonb_build_array('facts', 'unknowns', 'options', 'next_step')
      )
    )
  ),
  (
    null,
    'public',
    'energy-check-in',
    'Energy check-in',
    'Worldly',
    'Use this when the user is planning around mood, stress, or low energy.',
    '1',
    jsonb_build_object(
      'when_to_apply', jsonb_build_array('journal', 'planning', 'shutdown'),
      'questions_to_ask', jsonb_build_array(
        'How much energy is really left?',
        'What would feel heavy right now?',
        'What is the kindest honest version of this plan?'
      ),
      'biases_to_check', jsonb_build_array(
        'planning from ideal energy',
        'all-or-nothing thinking'
      ),
      'anti_patterns', jsonb_build_array(
        'using guilt as a planning tool',
        'treating rest as failure'
      ),
      'output_template', jsonb_build_object(
        'sections', jsonb_build_array('state', 'limits', 'small_next_step')
      )
    )
  );
