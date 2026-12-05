declare namespace Cloudflare {
  interface StagingEnv {
    DESK_PAUSED?: string;
    PUBLICATION_PAUSED?: string;
  }
  interface ProductionEnv {
    DESK_PAUSED?: string;
    PUBLICATION_PAUSED?: string;
  }
}
