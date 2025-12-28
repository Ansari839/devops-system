/**
 * AJV Schema Loader Utility
 *
 * Loads and compiles JSON schemas for validation using AJV.
 */

import Ajv, { type ValidateFunction, type ErrorObject } from 'ajv';
import addFormats from 'ajv-formats';
import { readFile } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

// Get the directory path for relative imports
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Default schemas directory relative to project root
const DEFAULT_SCHEMAS_DIR = join(__dirname, '../../../../.devops/schemas');

/** Validation result */
export interface ValidationResult {
  valid: boolean;
  errors: ErrorObject[] | null;
}

/** Schema names available in the system */
export type SchemaName = 'state' | 'report' | 'workflow-definition' | 'events';

/** Schema file mapping */
const SCHEMA_FILES: Record<SchemaName, string> = {
  state: 'state.schema.json',
  report: 'report.schema.json',
  'workflow-definition': 'workflow-definition.schema.json',
  events: 'events.schema.json',
};

/**
 * Schema loader and validator using AJV.
 */
export class SchemaLoader {
  private ajv: Ajv;
  private validators: Map<SchemaName, ValidateFunction> = new Map();
  private schemasDir: string;
  private loaded: boolean = false;

  constructor(schemasDir: string = DEFAULT_SCHEMAS_DIR) {
    this.schemasDir = schemasDir;
    this.ajv = new Ajv({
      allErrors: true,
      strict: true,
      validateFormats: true,
    });
    addFormats(this.ajv);
  }

  /**
   * Load and compile a specific schema.
   */
  async loadSchema(name: SchemaName): Promise<ValidateFunction> {
    if (this.validators.has(name)) {
      return this.validators.get(name)!;
    }

    const filename = SCHEMA_FILES[name];
    const filepath = join(this.schemasDir, filename);

    try {
      const content = await readFile(filepath, 'utf-8');
      const schema = JSON.parse(content);
      const validate = this.ajv.compile(schema);
      this.validators.set(name, validate);
      return validate;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Failed to load schema '${name}' from ${filepath}: ${message}`);
    }
  }

  /**
   * Load all available schemas.
   */
  async loadAllSchemas(): Promise<void> {
    if (this.loaded) return;

    const schemaNames = Object.keys(SCHEMA_FILES) as SchemaName[];

    await Promise.all(
      schemaNames.map(async (name) => {
        try {
          await this.loadSchema(name);
        } catch {
          // Schema may not exist yet (e.g., events.schema.json)
          // This is not an error during initial setup
        }
      })
    );

    this.loaded = true;
  }

  /**
   * Validate data against a schema.
   */
  async validate(name: SchemaName, data: unknown): Promise<ValidationResult> {
    const validate = await this.loadSchema(name);
    const valid = validate(data);

    return {
      valid: valid as boolean,
      errors: valid ? null : (validate.errors ?? null),
    };
  }

  /**
   * Validate data synchronously (schema must be pre-loaded).
   */
  validateSync(name: SchemaName, data: unknown): ValidationResult {
    const validate = this.validators.get(name);
    if (!validate) {
      throw new Error(`Schema '${name}' not loaded. Call loadSchema() first.`);
    }

    const valid = validate(data);
    return {
      valid: valid as boolean,
      errors: valid ? null : (validate.errors ?? null),
    };
  }

  /**
   * Check if a schema is loaded.
   */
  hasSchema(name: SchemaName): boolean {
    return this.validators.has(name);
  }

  /**
   * Format validation errors for display.
   */
  formatErrors(errors: ErrorObject[] | null): string {
    if (!errors || errors.length === 0) {
      return 'No errors';
    }

    return errors
      .map((err) => {
        const path = err.instancePath || '/';
        const message = err.message || 'Unknown error';
        return `${path}: ${message}`;
      })
      .join('\n');
  }
}

// Singleton instance for convenience
let defaultLoader: SchemaLoader | null = null;

/**
 * Get the default schema loader instance.
 */
export function getSchemaLoader(schemasDir?: string): SchemaLoader {
  if (!defaultLoader || schemasDir) {
    defaultLoader = new SchemaLoader(schemasDir);
  }
  return defaultLoader;
}

/**
 * Validate data against a schema using the default loader.
 */
export async function validateSchema(
  name: SchemaName,
  data: unknown
): Promise<ValidationResult> {
  const loader = getSchemaLoader();
  return loader.validate(name, data);
}
