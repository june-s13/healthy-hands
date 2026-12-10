export interface FhirBundleInput {
  rightControlAvg?: number | null;
  leftControlAvg?: number | null;
  painLevel: number;
}

export function buildFhirR4Bundle(input: FhirBundleInput) {
  const timestamp = new Date().toISOString();
  const entry: Array<Record<string, unknown>> = [];

  const pushObs = (code: string, display: string, value: number, unit: string) => {
    entry.push({
      resource: {
        resourceType: 'Observation',
        status: 'final',
        category: [
          {
            coding: [
              {
                system: 'http://terminology.hl7.org/CodeSystem/observation-category',
                code: 'exam',
                display: 'Exam',
              },
            ],
          },
        ],
        code: {
          coding: [{ system: 'http://loinc.org', code, display }],
          text: display,
        },
        effectiveDateTime: timestamp,
        valueQuantity: { value, unit },
      },
    });
  };

  if (input.rightControlAvg != null) pushObs('89020-2', 'Right Hand Target Control Score', Math.round(input.rightControlAvg), 'score/100');
  if (input.leftControlAvg != null) pushObs('89020-2', 'Left Hand Target Control Score', Math.round(input.leftControlAvg), 'score/100');
  pushObs('72514-3', 'Pain Severity 0-10 Verbal Numeric Rating', input.painLevel, '{score}');

  return { resourceType: 'Bundle', type: 'collection', timestamp, entry };
}
