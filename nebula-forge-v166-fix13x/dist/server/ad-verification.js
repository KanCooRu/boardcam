// Rewarded ads: the hook for an ad network's server-side verification (SSV).
//
// The reward rules already make the server start every ad ('shopAdStart': a nonce and the server's clock in the
// account's ledger), refuse a reward before the shortest ad can have run, and cap paid ads per Korean day in the
// ledger. What they cannot know is whether an ad was really shown. When an ad network is connected:
//   1. the client passes the nonce from the 'shopAdStart' receipt to the ad SDK as its custom data;
//   2. the network calls a verification route on this server (to be added with the SDK), which checks the
//      network's signature and stores {owner, nonce} in a table;
//   3. adProof below looks that row up and returns true (verified) or false (not yet verified).
// Returning undefined means no network is connected: the server-side clock and daily cap alone apply.
export async function adProof(db,owner,started,now){
 return undefined;
}
