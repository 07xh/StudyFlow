import type {PlatformState} from "../types";

export type PlatformAuthPhase="unverified"|"unconnected"|"checking"|"expired"|"failed";

export function platformAuthPhase(state:PlatformState,checking:boolean,checkFailed:boolean):PlatformAuthPhase{
  if(checking||state.status==="connecting")return "checking";
  if(checkFailed)return "failed";
  if(/会话(?:已|已经)?过期|登录(?:已|已经)?过期|(?:JWT|Cookie|Token)(?:\s*已)?\s*过期|SESSION_EXPIRED|LOGIN_EXPIRED/i.test(state.message))return "expired";
  if(state.status==="error"||/平台状态检测失败|连接失败|连接异常|验证失败|状态检测失败|接口请求失败/.test(state.message))return "failed";
  if(state.message==="等待检测真实登录状态"||state.message==="连接状态未确认")return "unverified";
  return "unconnected";
}
