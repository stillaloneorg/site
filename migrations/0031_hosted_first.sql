-- ask-for-a-document (decision 466): first reads offer pages with our own scans before pages that are only a link.
-- 'shown' sorts after 'holder_link', so scan_use DESC puts hosted pages first. units_first_read stays for the
-- five-minute collection figures, which walk pages by age.
CREATE INDEX units_hosted_first ON units(collection, scan_use DESC, opened_at, id)
  WHERE state = 'not_started' AND text_use = 'publish' AND scan_use <> 'none';
