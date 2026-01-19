import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  NoAuth,
  CustomAuth,
  createAuthProvider,
  getAuthMethodFromEnv,
  EmailPasswordAuth,
  ApiKeyAuth,
  CookieAuth,
} from "../auth/index.js";
import { createEmailPasswordAuthFromEnv } from "../auth/email-password.js";
import { createApiKeyAuthFromEnv } from "../auth/api-key.js";
import { createCookieAuthFromEnv } from "../auth/cookie.js";

describe("auth providers", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    // Reset environment before each test
    process.env = { ...originalEnv };
    vi.clearAllMocks();
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe("NoAuth", () => {
    it("should have name 'none'", () => {
      const auth = new NoAuth();
      expect(auth.name).toBe("none");
    });

    it("should have authenticate method", () => {
      const auth = new NoAuth();
      expect(typeof auth.authenticate).toBe("function");
    });
  });

  describe("CustomAuth", () => {
    it("should have name 'custom'", () => {
      const auth = new CustomAuth(async () => {});
      expect(auth.name).toBe("custom");
    });

    it("should call custom authenticate function", async () => {
      const mockFn = vi.fn().mockResolvedValue(undefined);
      const auth = new CustomAuth(mockFn);

      const mockPage = {} as Parameters<typeof auth.authenticate>[0];
      await auth.authenticate(mockPage);

      expect(mockFn).toHaveBeenCalledWith(mockPage);
    });

    it("should return true for verifyUserExists when no verify function provided", async () => {
      const auth = new CustomAuth(async () => {});
      const result = await auth.verifyUserExists();
      expect(result).toBe(true);
    });

    it("should call custom verify function when provided", async () => {
      const mockVerify = vi.fn().mockResolvedValue(false);
      const auth = new CustomAuth(async () => {}, mockVerify);

      const result = await auth.verifyUserExists();

      expect(mockVerify).toHaveBeenCalled();
      expect(result).toBe(false);
    });
  });

  describe("EmailPasswordAuth", () => {
    it("should throw error when baseUrl is missing", () => {
      expect(
        () =>
          new EmailPasswordAuth({
            baseUrl: "",
            email: "test@example.com",
            password: "password",
          }),
      ).toThrow("baseUrl is required");
    });

    it("should throw error when email is missing", () => {
      expect(
        () =>
          new EmailPasswordAuth({
            baseUrl: "https://example.com",
            email: "",
            password: "password",
          }),
      ).toThrow("email is required");
    });

    it("should throw error when password is missing", () => {
      expect(
        () =>
          new EmailPasswordAuth({
            baseUrl: "https://example.com",
            email: "test@example.com",
            password: "",
          }),
      ).toThrow("password is required");
    });

    it("should create instance with valid options", () => {
      const auth = new EmailPasswordAuth({
        baseUrl: "https://example.com",
        email: "test@example.com",
        password: "password",
      });

      expect(auth.name).toBe("email-password");
    });

    it("should use default options", () => {
      const auth = new EmailPasswordAuth({
        baseUrl: "https://example.com",
        email: "test@example.com",
        password: "password",
      });

      expect(auth.name).toBe("email-password");
    });
  });

  describe("createEmailPasswordAuthFromEnv", () => {
    it("should throw error when AUTH_EMAIL is missing", () => {
      delete process.env.AUTH_EMAIL;
      delete process.env.DOC_SCREENSHOT_USER_EMAIL;
      delete process.env.E2E_TEST_USER_EMAIL;
      process.env.AUTH_PASSWORD = "password";

      expect(() =>
        createEmailPasswordAuthFromEnv("https://example.com"),
      ).toThrow("AUTH_EMAIL and AUTH_PASSWORD environment variables");
    });

    it("should throw error when AUTH_PASSWORD is missing", () => {
      process.env.AUTH_EMAIL = "test@example.com";
      delete process.env.AUTH_PASSWORD;
      delete process.env.DOC_SCREENSHOT_USER_PASSWORD;
      delete process.env.E2E_TEST_USER_PASSWORD;

      expect(() =>
        createEmailPasswordAuthFromEnv("https://example.com"),
      ).toThrow("AUTH_EMAIL and AUTH_PASSWORD environment variables");
    });

    it("should create provider from AUTH_EMAIL and AUTH_PASSWORD", () => {
      process.env.AUTH_EMAIL = "test@example.com";
      process.env.AUTH_PASSWORD = "password123";

      const auth = createEmailPasswordAuthFromEnv("https://example.com");

      expect(auth).toBeInstanceOf(EmailPasswordAuth);
      expect(auth.name).toBe("email-password");
    });

    it("should use fallback env vars DOC_SCREENSHOT_USER_*", () => {
      delete process.env.AUTH_EMAIL;
      delete process.env.AUTH_PASSWORD;
      process.env.DOC_SCREENSHOT_USER_EMAIL = "doc@example.com";
      process.env.DOC_SCREENSHOT_USER_PASSWORD = "docpassword";

      const auth = createEmailPasswordAuthFromEnv("https://example.com");

      expect(auth).toBeInstanceOf(EmailPasswordAuth);
    });

    it("should use fallback env vars E2E_TEST_USER_*", () => {
      delete process.env.AUTH_EMAIL;
      delete process.env.AUTH_PASSWORD;
      delete process.env.DOC_SCREENSHOT_USER_EMAIL;
      delete process.env.DOC_SCREENSHOT_USER_PASSWORD;
      process.env.E2E_TEST_USER_EMAIL = "e2e@example.com";
      process.env.E2E_TEST_USER_PASSWORD = "e2epassword";

      const auth = createEmailPasswordAuthFromEnv("https://example.com");

      expect(auth).toBeInstanceOf(EmailPasswordAuth);
    });
  });

  describe("ApiKeyAuth", () => {
    it("should throw error when baseUrl is missing", () => {
      expect(
        () =>
          new ApiKeyAuth({
            baseUrl: "",
            apiKey: "key123",
          }),
      ).toThrow("baseUrl is required");
    });

    it("should throw error when apiKey is missing", () => {
      expect(
        () =>
          new ApiKeyAuth({
            baseUrl: "https://example.com",
            apiKey: "",
          }),
      ).toThrow("apiKey is required");
    });

    it("should create instance with valid options", () => {
      const auth = new ApiKeyAuth({
        baseUrl: "https://example.com",
        apiKey: "key123",
      });

      expect(auth.name).toBe("api-key");
    });

    it("should accept custom header name and format", () => {
      const auth = new ApiKeyAuth({
        baseUrl: "https://example.com",
        apiKey: "key123",
        headerName: "X-API-Key",
        headerFormat: "{key}",
      });

      expect(auth.name).toBe("api-key");
    });
  });

  describe("createApiKeyAuthFromEnv", () => {
    it("should throw error when AUTH_API_KEY is missing", () => {
      delete process.env.AUTH_API_KEY;

      expect(() => createApiKeyAuthFromEnv("https://example.com")).toThrow(
        "AUTH_API_KEY environment variable",
      );
    });

    it("should create provider from AUTH_API_KEY", () => {
      process.env.AUTH_API_KEY = "myapikey123";

      const auth = createApiKeyAuthFromEnv("https://example.com");

      expect(auth).toBeInstanceOf(ApiKeyAuth);
      expect(auth.name).toBe("api-key");
    });

    it("should use custom header settings from env", () => {
      process.env.AUTH_API_KEY = "myapikey123";
      process.env.AUTH_API_KEY_HEADER = "X-Custom-Header";
      process.env.AUTH_API_KEY_FORMAT = "Token {key}";

      const auth = createApiKeyAuthFromEnv("https://example.com");

      expect(auth).toBeInstanceOf(ApiKeyAuth);
    });
  });

  describe("CookieAuth", () => {
    it("should throw error when baseUrl is missing", () => {
      expect(
        () =>
          new CookieAuth({
            baseUrl: "",
            cookies: [{ name: "session", value: "abc", domain: "", path: "" }],
          }),
      ).toThrow("baseUrl is required");
    });

    it("should throw error when cookies array is empty", () => {
      expect(
        () =>
          new CookieAuth({
            baseUrl: "https://example.com",
            cookies: [],
          }),
      ).toThrow("at least one cookie is required");
    });

    it("should create instance with valid options", () => {
      const auth = new CookieAuth({
        baseUrl: "https://example.com",
        cookies: [
          {
            name: "session",
            value: "abc123",
            domain: "example.com",
            path: "/",
          },
        ],
      });

      expect(auth.name).toBe("cookie");
    });
  });

  describe("createCookieAuthFromEnv", () => {
    it("should throw error when AUTH_COOKIES is missing", () => {
      delete process.env.AUTH_COOKIES;

      expect(() => createCookieAuthFromEnv("https://example.com")).toThrow(
        "AUTH_COOKIES environment variable",
      );
    });

    it("should throw error for invalid JSON", () => {
      process.env.AUTH_COOKIES = "not valid json";

      expect(() => createCookieAuthFromEnv("https://example.com")).toThrow(
        "Failed to parse AUTH_COOKIES",
      );
    });

    it("should throw error when AUTH_COOKIES is not an array", () => {
      process.env.AUTH_COOKIES = '{"name":"session","value":"abc"}';

      expect(() => createCookieAuthFromEnv("https://example.com")).toThrow(
        "AUTH_COOKIES must be a JSON array",
      );
    });

    it("should create provider from valid AUTH_COOKIES", () => {
      process.env.AUTH_COOKIES = JSON.stringify([
        { name: "session", value: "abc123" },
        { name: "token", value: "xyz789" },
      ]);

      const auth = createCookieAuthFromEnv("https://example.com");

      expect(auth).toBeInstanceOf(CookieAuth);
      expect(auth.name).toBe("cookie");
    });
  });

  describe("getAuthMethodFromEnv", () => {
    it("should return 'none' when AUTH_METHOD is not set and no other vars", () => {
      delete process.env.AUTH_METHOD;
      delete process.env.AUTH_EMAIL;
      delete process.env.AUTH_API_KEY;
      delete process.env.AUTH_COOKIES;
      delete process.env.DOC_SCREENSHOT_USER_EMAIL;
      delete process.env.E2E_TEST_USER_EMAIL;

      expect(getAuthMethodFromEnv()).toBe("none");
    });

    it("should return 'email-password' when AUTH_METHOD is email-password", () => {
      process.env.AUTH_METHOD = "email-password";
      expect(getAuthMethodFromEnv()).toBe("email-password");
    });

    it("should normalize email_password to email-password", () => {
      process.env.AUTH_METHOD = "email_password";
      expect(getAuthMethodFromEnv()).toBe("email-password");
    });

    it("should normalize emailpassword to email-password", () => {
      process.env.AUTH_METHOD = "emailpassword";
      expect(getAuthMethodFromEnv()).toBe("email-password");
    });

    it("should return 'api-key' when AUTH_METHOD is api-key", () => {
      process.env.AUTH_METHOD = "api-key";
      expect(getAuthMethodFromEnv()).toBe("api-key");
    });

    it("should normalize api_key to api-key", () => {
      process.env.AUTH_METHOD = "api_key";
      expect(getAuthMethodFromEnv()).toBe("api-key");
    });

    it("should return 'cookie' when AUTH_METHOD is cookie", () => {
      process.env.AUTH_METHOD = "cookie";
      expect(getAuthMethodFromEnv()).toBe("cookie");
    });

    it("should normalize cookies to cookie", () => {
      process.env.AUTH_METHOD = "cookies";
      expect(getAuthMethodFromEnv()).toBe("cookie");
    });

    it("should return 'custom' when AUTH_METHOD is custom", () => {
      process.env.AUTH_METHOD = "custom";
      expect(getAuthMethodFromEnv()).toBe("custom");
    });

    it("should auto-detect email-password from AUTH_EMAIL", () => {
      delete process.env.AUTH_METHOD;
      process.env.AUTH_EMAIL = "test@example.com";

      expect(getAuthMethodFromEnv()).toBe("email-password");
    });

    it("should auto-detect email-password from DOC_SCREENSHOT_USER_EMAIL", () => {
      delete process.env.AUTH_METHOD;
      delete process.env.AUTH_EMAIL;
      process.env.DOC_SCREENSHOT_USER_EMAIL = "test@example.com";

      expect(getAuthMethodFromEnv()).toBe("email-password");
    });

    it("should auto-detect api-key from AUTH_API_KEY", () => {
      delete process.env.AUTH_METHOD;
      delete process.env.AUTH_EMAIL;
      delete process.env.DOC_SCREENSHOT_USER_EMAIL;
      delete process.env.E2E_TEST_USER_EMAIL;
      process.env.AUTH_API_KEY = "key123";

      expect(getAuthMethodFromEnv()).toBe("api-key");
    });

    it("should auto-detect cookie from AUTH_COOKIES", () => {
      delete process.env.AUTH_METHOD;
      delete process.env.AUTH_EMAIL;
      delete process.env.DOC_SCREENSHOT_USER_EMAIL;
      delete process.env.E2E_TEST_USER_EMAIL;
      delete process.env.AUTH_API_KEY;
      process.env.AUTH_COOKIES = '[{"name":"session","value":"abc"}]';

      expect(getAuthMethodFromEnv()).toBe("cookie");
    });

    it("should return 'none' for unknown method with warning", () => {
      process.env.AUTH_METHOD = "unknown-method";

      expect(getAuthMethodFromEnv()).toBe("none");
    });
  });

  describe("createAuthProvider", () => {
    beforeEach(() => {
      process.env.AUTH_EMAIL = "test@example.com";
      process.env.AUTH_PASSWORD = "password123";
      process.env.AUTH_API_KEY = "apikey123";
      process.env.AUTH_COOKIES = '[{"name":"session","value":"abc"}]';
    });

    it("should create NoAuth for 'none' method", () => {
      const auth = createAuthProvider("none", "https://example.com");
      expect(auth).toBeInstanceOf(NoAuth);
    });

    it("should create EmailPasswordAuth for 'email-password' method", () => {
      const auth = createAuthProvider("email-password", "https://example.com");
      expect(auth).toBeInstanceOf(EmailPasswordAuth);
    });

    it("should create ApiKeyAuth for 'api-key' method", () => {
      const auth = createAuthProvider("api-key", "https://example.com");
      expect(auth).toBeInstanceOf(ApiKeyAuth);
    });

    it("should create CookieAuth for 'cookie' method", () => {
      const auth = createAuthProvider("cookie", "https://example.com");
      expect(auth).toBeInstanceOf(CookieAuth);
    });

    it("should throw error for 'custom' method", () => {
      expect(() => createAuthProvider("custom", "https://example.com")).toThrow(
        "Custom auth provider must be created manually",
      );
    });

    it("should default to NoAuth for undefined method", () => {
      const auth = createAuthProvider(
        undefined as unknown as "none",
        "https://example.com",
      );
      expect(auth).toBeInstanceOf(NoAuth);
    });
  });
});
