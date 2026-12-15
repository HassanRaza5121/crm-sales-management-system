ALTER TABLE "Task" ADD COLUMN "automationKey" TEXT;
CREATE UNIQUE INDEX "Task_automationKey_key" ON "Task"("automationKey");
