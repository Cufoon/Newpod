import type {
  GlobalState,
  ActionSetHandler,
  ActionGetHandler
} from './interface';

export const initialState: GlobalState = {
  account_id: '',
  auth: 0,
  provider: 'dnspod'
};

export const enum Action {
  CHANGE_ACCOUNT_ID = 'change_account_id',
  CHANGE_AUTH = 'change_auth',
  CHANGE_PROVIDER = 'change_provider',
  RESET = 'reset'
}

export type ActionState = {
  [Action.CHANGE_ACCOUNT_ID]: GlobalState['account_id'];
  [Action.CHANGE_AUTH]: GlobalState['auth'];
  [Action.CHANGE_PROVIDER]: GlobalState['provider'];
  [Action.RESET]: GlobalState;
};

export const actionsSet: { [index in Action]: ActionSetHandler<index> } = {
  [Action.CHANGE_ACCOUNT_ID]: (state, payload) => ({
    ...state,
    account_id: payload
  }),
  [Action.CHANGE_AUTH]: (state, payload) => ({ ...state, auth: payload }),
  [Action.CHANGE_PROVIDER]: (state, payload) => ({ ...state, provider: payload }),
  [Action.RESET]: () => initialState
};

export const actionsGet: { [index in Action]: ActionGetHandler<index> } = {
  [Action.CHANGE_ACCOUNT_ID]: (state) => state.account_id,
  [Action.CHANGE_AUTH]: (state) => state.auth,
  [Action.CHANGE_PROVIDER]: (state) => state.provider,
  [Action.RESET]: (state) => state
};
