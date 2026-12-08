# ForgeFlow 0.8.3

ForgeFlow 0.8.3 refreshes the complete light appearance with richer surfaces,
subtle color, clearer depth and stronger active states.

Deployment cards now lead with the exact container identity, repository,
environment and a stable visual accent. Live and Gitea commits are shown side by
side, with an explicit confirmation when both sources agree.

Deployment reconciliation now revisits stale failed records. When the requested
commit is healthy on Unraid it is corrected to success. When a newer commit is
both live and current on Gitea, the old failure is marked as superseded instead
of remaining an apparently current incident.
