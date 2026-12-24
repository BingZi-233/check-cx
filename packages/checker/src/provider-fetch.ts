import dns from "node:dns";
import { isIP, type LookupFunction } from "node:net";
import { Agent } from "undici";
import { isPrivateAddress, parseProviderURL } from "@check-cx/domain";

export class ProviderAddressError extends Error {}

export const lookupPublicAddress: LookupFunction = (hostname, options, callback) => {
  // 不沿用 net.connect 的 ADDRCONFIG / family 限制，先检查全部 A 和 AAAA。
  dns.lookup(hostname, { all: true, family: 0 }, (error, addresses) => {
    if (error) return callback(error, "");
    if (!addresses.length || addresses.some(({ address, family }) => !family || isIP(address) !== family)) {
      return callback(new ProviderAddressError("Base URL 的 DNS 解析结果无效"), "");
    }
    if (addresses.some(({ address }) => isPrivateAddress(address))) {
      return callback(new ProviderAddressError("Base URL 不能解析到本机、内网、链路本地或云元数据地址"), "");
    }
    // 直接将已校验的 IP 交给套接字，保留原域名用于 Host 和 TLS 校验。
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
};

// 每个请求都要重新解析，禁止复用上一次校验的连接。
const dispatcher = new Agent({
  pipelining: 0,
  allowH2: false,
  autoSelectFamily: true,
  connect: { lookup: lookupPublicAddress },
});

export async function providerFetch(input: string | URL | Request, init: RequestInit): Promise<Response> {
  // IP 字面量不会触发 lookup，必须单独校验实际请求地址。
  parseProviderURL(input instanceof Request ? input.url : String(input));
  const options: RequestInit & { dispatcher: Agent } = {
    ...init,
    redirect: init.redirect === "manual" ? "manual" : "error",
    dispatcher,
  };
  try {
    return await fetch(input, options);
  } catch (error) {
    // Node fetch 会把 lookup 的错误包在 TypeError("fetch failed") 中。
    if (error instanceof Error && error.cause instanceof ProviderAddressError) throw error.cause;
    throw error;
  }
}
