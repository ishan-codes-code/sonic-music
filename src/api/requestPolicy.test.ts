// --------------------------------------------------------------------------
// Tests for the apiClient request policy (login 401 refresh skip + toast
// suppression for the inline-error screens and silent background endpoints).
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/api/requestPolicy.test.js
//
// These files are never imported by app code, so Metro never bundles them.
//
// NOTE: this suite executes the EXACT predicates the interceptor runs, but
// not the interceptor wiring itself — apiClient imports axios + SecureStore,
// which do not load under node:test. The wiring (one call per predicate) is
// verified by reading `src/api/apiClient.ts`.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isAdminUsersRequest,
  isHistoryTokenRequest,
  isLoginRequest,
  isLyricsRequest,
  isRefreshRequest,
  isSharedPlaylistRequest,
  isSharingErrorCode,
  isSignupRequest,
  isTasteSignalRequest,
  shouldSkipRefresh,
  shouldSuppressErrorToast,
  shouldSuppressSuccessToast,
} from './requestPolicy';

describe('request matching', () => {
  test('matches login relatively and absolutely', () => {
    assert.equal(isLoginRequest('/auth/login'), true);
    assert.equal(
      isLoginRequest('https://sonic.example.com/auth/login'),
      true,
    );
    assert.equal(isLoginRequest(undefined), false);
    assert.equal(isLoginRequest('/auth/signup'), false);
    assert.equal(isLoginRequest('/auth/refresh'), false);
    assert.equal(isLoginRequest('/auth/me'), false);
  });

  test('matches refresh relatively and absolutely', () => {
    assert.equal(isRefreshRequest('/auth/refresh'), true);
    assert.equal(
      isRefreshRequest('https://sonic.example.com/auth/refresh'),
      true,
    );
    assert.equal(isRefreshRequest(undefined), false);
    assert.equal(isRefreshRequest('/auth/login'), false);
    assert.equal(isRefreshRequest('/auth/me'), false);
  });

  test('matches signup relatively and absolutely', () => {
    assert.equal(isSignupRequest('/auth/signup'), true);
    assert.equal(
      isSignupRequest('https://sonic.example.com/auth/signup'),
      true,
    );
    assert.equal(isSignupRequest(undefined), false);
    assert.equal(isSignupRequest('/auth/login'), false);
  });

  test('matches the admin users list and per-user actions, nothing else', () => {
    assert.equal(isAdminUsersRequest('/admin/users'), true);
    assert.equal(isAdminUsersRequest('/admin/users/abc/approve'), true);
    assert.equal(
      isAdminUsersRequest('https://sonic.example.com/admin/users'),
      true,
    );
    assert.equal(isAdminUsersRequest(undefined), false);
    assert.equal(isAdminUsersRequest('/admin/songs'), false);
    assert.equal(isAdminUsersRequest('/admin/storage'), false);
    assert.equal(isAdminUsersRequest('/auth/me'), false);
  });

  test('matches /song/:id/lyrics only, relatively and absolutely', () => {
    assert.equal(isLyricsRequest('/song/abc-123/lyrics'), true);
    assert.equal(
      isLyricsRequest('https://sonic.example.com/song/abc-123/lyrics'),
      true,
    );
    assert.equal(isLyricsRequest(undefined), false);
    assert.equal(isLyricsRequest('/song/play'), false);
    assert.equal(isLyricsRequest('/song/job/abc-123'), false);
    assert.equal(isLyricsRequest('/song/abc-123/correct'), false);
    assert.equal(isLyricsRequest('/songs/abc-123/lyrics'), false);
    assert.equal(isLyricsRequest('/playlists'), false);
  });
});

describe('401 refresh skip', () => {
  test('login 401s skip refresh so the server error reaches the screen', () => {
    assert.equal(shouldSkipRefresh('/auth/login'), true);
    assert.equal(
      shouldSkipRefresh('https://sonic.example.com/auth/login'),
      true,
    );
  });

  test('refresh 401s skip refresh so the interceptor never refreshes twice', () => {
    assert.equal(shouldSkipRefresh('/auth/refresh'), true);
    assert.equal(
      shouldSkipRefresh('https://sonic.example.com/auth/refresh'),
      true,
    );
  });

  test('every other 401 still refreshes', () => {
    assert.equal(shouldSkipRefresh('/auth/me'), false);
    assert.equal(shouldSkipRefresh('/auth/signup'), false);
    assert.equal(shouldSkipRefresh('/admin/users'), false);
    assert.equal(shouldSkipRefresh('/playlists'), false);
    assert.equal(shouldSkipRefresh(undefined), false);
  });

  test('history-token 401s enter refresh so the retry uses a fresh token', () => {
    // A 401 here means the access token has no sessionId: the interceptor
    // refreshes, then retries once. Skipping would strand the retry on the
    // same session-less token.
    assert.equal(shouldSkipRefresh('/auth/history-token'), false);
    assert.equal(
      shouldSkipRefresh('https://sonic.example.com/auth/history-token'),
      false,
    );
  });
});

describe('toast suppression', () => {
  test('signup + admin users skip the success toast (shown once elsewhere)', () => {
    assert.equal(shouldSuppressSuccessToast('/auth/signup'), true);
    assert.equal(shouldSuppressSuccessToast('/admin/users/x/approve'), true);
    assert.equal(shouldSuppressSuccessToast('/auth/login'), false);
    assert.equal(shouldSuppressSuccessToast('/playlists'), false);
    assert.equal(shouldSuppressSuccessToast(undefined), false);
  });

  test('inline-error screens skip the error toast (no duplicate messages)', () => {
    assert.equal(shouldSuppressErrorToast('/auth/login'), true);
    assert.equal(shouldSuppressErrorToast('/auth/signup'), true);
    assert.equal(shouldSuppressErrorToast('/admin/users'), true);
    assert.equal(
      shouldSuppressErrorToast('/admin/users/x/remove-admin'),
      true,
    );
  });

  test('other endpoints keep the global error toast', () => {
    assert.equal(shouldSuppressErrorToast('/auth/me'), false);
    assert.equal(shouldSuppressErrorToast('/auth/refresh'), false);
    assert.equal(shouldSuppressErrorToast('/admin/songs'), false);
    assert.equal(shouldSuppressErrorToast('/admin/storage'), false);
    assert.equal(shouldSuppressErrorToast('/playlists'), false);
    assert.equal(shouldSuppressErrorToast('/song/play'), false);
    assert.equal(shouldSuppressErrorToast(undefined), false);
  });

  test('history-token failures stay silent (old token kept, retried later)', () => {
    assert.equal(isHistoryTokenRequest('/auth/history-token'), true);
    assert.equal(
      isHistoryTokenRequest('https://sonic.example.com/auth/history-token'),
      true,
    );
    assert.equal(isHistoryTokenRequest(undefined), false);
    assert.equal(isHistoryTokenRequest('/auth/history'), false);
    assert.equal(shouldSuppressErrorToast('/auth/history-token'), true);
    // Success needs no suppression: the response carries no message.
    assert.equal(shouldSuppressSuccessToast('/auth/history-token'), false);
  });

  test('lyrics failures skip the error toast (inline states instead)', () => {
    // A 503 renders "Couldn't load lyrics" + Retry in the lyrics view; a
    // global toast as well would double-report the same failure.
    assert.equal(shouldSuppressErrorToast('/song/abc-123/lyrics'), true);
    assert.equal(
      shouldSuppressErrorToast(
        'https://sonic.example.com/song/abc-123/lyrics',
      ),
      true,
    );
    // Success needs no suppression: GETs never toast on success.
    assert.equal(shouldSuppressSuccessToast('/song/abc-123/lyrics'), false);
  });

  test('shared-playlist preview/save skip the error toast (owned states)', () => {
    // The preview screen renders every failure inline and the save flow
    // toasts its own mapped message; a global toast as well would
    // double-report the same failure. Plain playlist URLs are unaffected.
    assert.equal(
      isSharedPlaylistRequest('/playlist/shared/Ab3dEf7hJ2/preview'),
      true,
    );
    assert.equal(
      isSharedPlaylistRequest('/playlist/shared/Ab3dEf7hJ2/save'),
      true,
    );
    assert.equal(isSharedPlaylistRequest(undefined), false);
    assert.equal(isSharedPlaylistRequest('/playlist/getAll'), false);
    assert.equal(isSharedPlaylistRequest('/playlist/abc/songs'), false);
    assert.equal(
      shouldSuppressErrorToast('/playlist/shared/Ab3dEf7hJ2/preview'),
      true,
    );
    // Success needs no suppression: the preview is a GET and the save
    // response carries no message.
    assert.equal(
      shouldSuppressSuccessToast('/playlist/shared/Ab3dEf7hJ2/save'),
      false,
    );
  });

  test('recognized sharing codes skip the error toast (mapped by callers)', () => {
    // Publish/unpublish share PATCH /playlist/:id with plain edits, so those
    // failures skip by response code instead of by URL.
    assert.equal(isSharingErrorCode('SHARING_UNAVAILABLE'), true);
    assert.equal(isSharingErrorCode('SHARING_RATE_LIMITED'), true);
    assert.equal(isSharingErrorCode('SHARE_NOT_FOUND'), true);
    assert.equal(isSharingErrorCode('SOMETHING_ELSE'), false);
    assert.equal(isSharingErrorCode(''), false);
    assert.equal(isSharingErrorCode(undefined), false);
    assert.equal(isSharingErrorCode(null), false);
    assert.equal(isSharingErrorCode(503), false);
  });

  test('taste signals stay silent either way (fire-and-forget)', () => {
    assert.equal(isTasteSignalRequest('/listening/taste-signal'), true);
    assert.equal(
      isTasteSignalRequest(
        'https://sonic.example.com/listening/taste-signal',
      ),
      true,
    );
    assert.equal(isTasteSignalRequest(undefined), false);
    assert.equal(isTasteSignalRequest('/listening/event'), false);
    assert.equal(isTasteSignalRequest('/listening/history'), false);
    assert.equal(shouldSuppressErrorToast('/listening/taste-signal'), true);
    assert.equal(shouldSuppressSuccessToast('/listening/taste-signal'), true);
  });
});
