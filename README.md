# ProductionERP

Manufacturing ERP application and supporting factory tools.

## Repository layout

- [erp/](./erp/) - React frontend, Fastify API, Prisma schema, and database SQL.
- [docs/](./docs/) - Setup guides, module documentation, and historical plans.
- [essl-bridge/](./essl-bridge/) - Biometric attendance integration.
- [spc/](./spc/) - Standalone statistical process control tool.
- [pythonproject/](./pythonproject/) - Older production-report utility.
- [references/](./references/) - Reference documents and spreadsheets.
- [archive/](./archive/) - Preserved project ZIP and source backup.

Start with the [project overview](./docs/PROJECT_OVERVIEW.md) and
[setup guide](./docs/SETUP_GUIDE.md). To resume refactoring, read the
[phase-wise implementation plan](./docs/plans/ERP_REFACTOR_PLAN.md), including its
handoff checklist and current blockers. The target is a separate deployment and
database per company; broader company configurability remains in progress.