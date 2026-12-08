import type {PlatformState} from "../types";

export type PlatformAuthPhase="unverified"|"unconnected"|"checking"|"expired"|"failed";

export function platformAuthPhase(state:PlatformState,checking:boolean,checkFailed:boolean):PlatformAuthPhase{
  if(checking||state.status==="connecting")return "checking";
  if(checkFailed)return "failed";
  const message=state.message||"";
  // Mixed backend messages cannot establish whether credentials or the network failed.
  if(/未安装原版运行时、未登录或网络不可用|会话失效或课程接口不可用|会话失效、网络错误或课堂数据不完整/.test(message))return "unverified";
  if(/会话(?:已|已经)?过期|登录(?:已|已经)?过期|(?:JWT|Cookie|Token)(?:\s*已)?\s*过期|SESSION_EXPIRED|LOGIN_EXPIRED|U校园会话已失效/i.test(message))return "expired";
  if(state.status==="error"||/平台状态检测失败|连接失败|连接异常|验证失败|状态检测失败|接口请求失败|凭据存储异常|课程接口暂不可用|课程响应格式不匹配/.test(message))return "failed";
  if(/尚未登录|^未登录$|未导入学习通登录会话|未配置有效雨课堂登录会话|尚未配置 U校园会话/.test(message))return "unconnected";
  return "unverified";
}
