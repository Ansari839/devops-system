/**
 * Contract Validator
 *
 * T073: Validates API responses against OpenAPI contract.
 */

import {
  createValidationResult,
  type ValidationResult,
  type FormattedValidationError,
} from './error-formatter.js';

/** HTTP method type */
export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';

/** API response to validate */
export interface ApiResponse {
  status: number;
  headers: Record<string, string>;
  body: unknown;
}

/** Expected response contract */
export interface ResponseContract {
  status: number;
  contentType?: string;
  schema?: Record<string, unknown>;
  requiredHeaders?: string[];
}

/** Endpoint contract */
export interface EndpointContract {
  path: string;
  method: HttpMethod;
  responses: Record<number, ResponseContract>;
}

/**
 * ContractValidator - validates API responses against OpenAPI contract.
 */
export class ContractValidator {
  private contracts: Map<string, EndpointContract> = new Map();

  constructor() {
    // Register default contracts based on OpenAPI spec
    this.registerDefaultContracts();
  }

  /**
   * Register an endpoint contract.
   */
  registerContract(contract: EndpointContract): void {
    const key = `${contract.method}:${contract.path}`;
    this.contracts.set(key, contract);
  }

  /**
   * Validate an API response against its contract.
   */
  validateResponse(
    method: HttpMethod,
    path: string,
    response: ApiResponse
  ): ValidationResult {
    const key = `${method}:${this.normalizePath(path)}`;
    const contract = this.contracts.get(key);

    if (!contract) {
      return createValidationResult(true); // No contract = skip validation
    }

    const errors: FormattedValidationError[] = [];

    // Get expected response for this status
    const expectedResponse = contract.responses[response.status];

    if (!expectedResponse) {
      // Check if this status is documented
      const documentedStatuses = Object.keys(contract.responses).join(', ');
      errors.push({
        path: '/status',
        message: `Unexpected status code ${response.status}. Documented: ${documentedStatuses}`,
        keyword: 'status',
      });
      return createValidationResult(false, errors);
    }

    // Validate content type
    if (expectedResponse.contentType) {
      const contentType = response.headers['content-type'] || '';
      if (!contentType.includes(expectedResponse.contentType)) {
        errors.push({
          path: '/headers/content-type',
          message: `Expected ${expectedResponse.contentType}, got ${contentType}`,
          keyword: 'contentType',
        });
      }
    }

    // Validate required headers
    if (expectedResponse.requiredHeaders) {
      for (const header of expectedResponse.requiredHeaders) {
        if (!(header.toLowerCase() in response.headers)) {
          errors.push({
            path: `/headers/${header}`,
            message: `Missing required header: ${header}`,
            keyword: 'required',
          });
        }
      }
    }

    // Validate response body structure (basic validation)
    if (expectedResponse.schema && response.body) {
      const bodyErrors = this.validateBodyStructure(
        response.body,
        expectedResponse.schema
      );
      errors.push(...bodyErrors);
    }

    return createValidationResult(errors.length === 0, errors);
  }

  /**
   * Validate response body against schema structure.
   */
  private validateBodyStructure(
    body: unknown,
    schema: Record<string, unknown>,
    path = ''
  ): FormattedValidationError[] {
    const errors: FormattedValidationError[] = [];

    if (schema.type === 'object' && typeof body === 'object' && body !== null) {
      const required = (schema.required as string[]) || [];
      const properties = (schema.properties as Record<string, unknown>) || {};

      // Check required properties
      for (const prop of required) {
        if (!(prop in (body as Record<string, unknown>))) {
          errors.push({
            path: `${path}/${prop}`,
            message: `Missing required property: ${prop}`,
            keyword: 'required',
          });
        }
      }

      // Validate property types
      for (const [prop, propSchema] of Object.entries(properties)) {
        if (prop in (body as Record<string, unknown>)) {
          const value = (body as Record<string, unknown>)[prop];
          const typeErrors = this.validateType(
            value,
            propSchema as Record<string, unknown>,
            `${path}/${prop}`
          );
          errors.push(...typeErrors);
        }
      }
    } else if (schema.type === 'array' && Array.isArray(body)) {
      const items = schema.items as Record<string, unknown>;
      if (items) {
        body.forEach((item, index) => {
          const itemErrors = this.validateBodyStructure(
            item,
            items,
            `${path}[${index}]`
          );
          errors.push(...itemErrors);
        });
      }
    }

    return errors;
  }

  /**
   * Validate value type.
   */
  private validateType(
    value: unknown,
    schema: Record<string, unknown>,
    path: string
  ): FormattedValidationError[] {
    const errors: FormattedValidationError[] = [];
    const expectedType = schema.type as string;

    if (expectedType === 'string' && typeof value !== 'string') {
      errors.push({
        path,
        message: `Expected string, got ${typeof value}`,
        keyword: 'type',
      });
    } else if (expectedType === 'number' && typeof value !== 'number') {
      errors.push({
        path,
        message: `Expected number, got ${typeof value}`,
        keyword: 'type',
      });
    } else if (expectedType === 'integer' && (!Number.isInteger(value))) {
      errors.push({
        path,
        message: `Expected integer, got ${typeof value}`,
        keyword: 'type',
      });
    } else if (expectedType === 'boolean' && typeof value !== 'boolean') {
      errors.push({
        path,
        message: `Expected boolean, got ${typeof value}`,
        keyword: 'type',
      });
    } else if (expectedType === 'array' && !Array.isArray(value)) {
      errors.push({
        path,
        message: `Expected array, got ${typeof value}`,
        keyword: 'type',
      });
    } else if (expectedType === 'object' && (typeof value !== 'object' || value === null)) {
      errors.push({
        path,
        message: `Expected object, got ${typeof value}`,
        keyword: 'type',
      });
    }

    return errors;
  }

  /**
   * Normalize path by replacing path parameters with placeholders.
   */
  private normalizePath(path: string): string {
    // Replace UUIDs with placeholder
    return path.replace(
      /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi,
      '{id}'
    );
  }

  /**
   * Register default contracts from OpenAPI spec.
   */
  private registerDefaultContracts(): void {
    // GET /api/workflows
    this.registerContract({
      path: '/api/workflows',
      method: 'GET',
      responses: {
        200: {
          contentType: 'application/json',
          schema: {
            type: 'object',
            required: ['workflows', 'total', 'limit', 'offset'],
            properties: {
              workflows: { type: 'array' },
              total: { type: 'integer' },
              limit: { type: 'integer' },
              offset: { type: 'integer' },
            },
          },
        },
      },
    });

    // POST /api/workflows
    this.registerContract({
      path: '/api/workflows',
      method: 'POST',
      responses: {
        201: {
          contentType: 'application/json',
          schema: {
            type: 'object',
            required: ['id', 'name', 'status', 'environment'],
          },
        },
        400: {
          contentType: 'application/json',
          schema: {
            type: 'object',
            required: ['code', 'message'],
          },
        },
      },
    });

    // GET /api/workflows/{id}
    this.registerContract({
      path: '/api/workflows/{id}',
      method: 'GET',
      responses: {
        200: {
          contentType: 'application/json',
          schema: {
            type: 'object',
            required: ['id', 'name', 'status', 'environment'],
          },
        },
        404: {
          contentType: 'application/json',
          schema: {
            type: 'object',
            required: ['code', 'message'],
          },
        },
      },
    });

    // GET /api/approvals
    this.registerContract({
      path: '/api/approvals',
      method: 'GET',
      responses: {
        200: {
          contentType: 'application/json',
          schema: {
            type: 'array',
          },
        },
      },
    });
  }
}

// Singleton instance
let contractValidatorInstance: ContractValidator | null = null;

/**
 * Get the ContractValidator singleton.
 */
export function getContractValidator(): ContractValidator {
  if (!contractValidatorInstance) {
    contractValidatorInstance = new ContractValidator();
  }
  return contractValidatorInstance;
}
