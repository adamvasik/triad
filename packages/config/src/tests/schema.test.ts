import { ConfigSchema } from '../schema';
import { ZodError } from 'zod';

describe('ConfigSchema Validation', () => {
  const validConfig = {
    meta: { id: 'car_v1', name: 'Car Config', version: '1.0.0' },
    assets: [
      {
        id: 'car_body',
        type: 'glb',
        url: 'https://example.com/car.glb',
      },
    ],
    fields: [
      { id: 'color', type: 'color', label: 'Color', default: '#ff0000' },
      { id: 'spoiler', type: 'boolean', label: 'Spoiler', default: false },
    ],
    bindings: [
      {
        fieldId: 'color',
        stages: [
          {
            name: 'finalize',
            actions: [
              {
                type: 'setColor',
                target: ['BodyMesh'],
                color: { var: 'fields.color' },
              },
            ],
          },
        ],
      },
    ],
  };

  it('should pass validation for a valid config object', () => {
    const result = ConfigSchema.safeParse(validConfig);
    expect(result.success).toBe(true);
  });

  it('should fail validation if a required field is missing (e.g., meta.id)', () => {
    const invalidConfig = {
      ...validConfig,
      meta: { ...validConfig.meta, id: undefined },
    };
    const result = ConfigSchema.safeParse(invalidConfig);
    expect(result.success).toBe(false);
    // Check if the error message mentions the 'id' field
    const error = (result as { error: ZodError }).error;
    expect(error.issues[0].path).toContain('id');
  });

  it('should fail validation for an unknown field type', () => {
    const invalidConfig = {
      ...validConfig,
      fields: [
        ...validConfig.fields,
        { id: 'bad', type: 'unknown_type', label: 'Bad', default: 'value' },
      ],
    };
    const result = ConfigSchema.safeParse(invalidConfig);
    expect(result.success).toBe(false);
    const error = (result as { error: ZodError }).error;
    expect(error.issues[0].message).toContain("Invalid discriminator value");
  });

  it('should fail validation for an unknown action type', () => {
    const invalidConfig = {
      ...validConfig,
      bindings: [
        {
          fieldId: 'color',
          stages: [
            {
              name: 'finalize',
              actions: [{ type: 'unknownAction', target: ['something'] }],
            },
          ],
        },
      ],
    };
    const result = ConfigSchema.safeParse(invalidConfig);
    expect(result.success).toBe(false);
    const error = (result as { error: ZodError }).error;
    expect(error.issues[0].message).toContain("Invalid discriminator value");
  });

  it('should fail validation for an invalid hex color format', () => {
    const invalidConfig = {
        ...validConfig,
        fields: [{ id: 'color', type: 'color', label: 'Color', default: 'not-a-color' }],
    };
    const result = ConfigSchema.safeParse(invalidConfig);
    expect(result.success).toBe(false);
    const error = (result as { error: ZodError }).error;
    expect(error.issues[0].message).toContain("Invalid hex color format");
  });
});