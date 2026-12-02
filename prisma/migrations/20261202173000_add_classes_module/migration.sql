-- AlterTable
ALTER TABLE `systemsetting` ADD COLUMN `classesEnabled` BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE `classplan` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL DEFAULT '',
    `name` VARCHAR(120) NOT NULL,
    `classesPerWeek` INTEGER NOT NULL DEFAULT 1,
    `price` DECIMAL(10, 2) NOT NULL DEFAULT 0,
    `description` TEXT NULL,
    `displayOrder` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `ClassPlan_tenant_active_order_idx`(`tenantId`, `isActive`, `displayOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `clubclass` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL DEFAULT '',
    `courtId` VARCHAR(191) NOT NULL,
    `title` VARCHAR(160) NOT NULL,
    `description` TEXT NULL,
    `coachName` VARCHAR(120) NULL,
    `level` VARCHAR(60) NULL,
    `dayOfWeek` INTEGER NOT NULL,
    `startTime` VARCHAR(10) NOT NULL,
    `endTime` VARCHAR(10) NOT NULL,
    `maxCapacity` INTEGER NOT NULL DEFAULT 4,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `isEnrollmentOpen` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `ClubClass_tenant_court_day_active_idx`(`tenantId`, `courtId`, `dayOfWeek`, `isActive`),
    INDEX `ClubClass_tenant_active_day_time_idx`(`tenantId`, `isActive`, `dayOfWeek`, `startTime`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `classenrollment` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL DEFAULT '',
    `classId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `planId` VARCHAR(191) NULL,
    `status` ENUM('ACTIVE', 'CANCELLED') NOT NULL DEFAULT 'ACTIVE',
    `source` ENUM('ADMIN', 'PWA') NOT NULL DEFAULT 'ADMIN',
    `notes` TEXT NULL,
    `enrolledAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `cancelledAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `ClassEnrollment_tenant_class_status_idx`(`tenantId`, `classId`, `status`),
    INDEX `ClassEnrollment_tenant_user_status_idx`(`tenantId`, `userId`, `status`),
    UNIQUE INDEX `ClassEnrollment_tenant_class_user_key`(`tenantId`, `classId`, `userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `classplan` ADD CONSTRAINT `ClassPlan_tenantId_fkey` FOREIGN KEY (`tenantId`) REFERENCES `tenant`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `clubclass` ADD CONSTRAINT `ClubClass_tenantId_fkey` FOREIGN KEY (`tenantId`) REFERENCES `tenant`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `clubclass` ADD CONSTRAINT `ClubClass_courtId_fkey` FOREIGN KEY (`courtId`) REFERENCES `court`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `classenrollment` ADD CONSTRAINT `ClassEnrollment_tenantId_fkey` FOREIGN KEY (`tenantId`) REFERENCES `tenant`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `classenrollment` ADD CONSTRAINT `ClassEnrollment_classId_fkey` FOREIGN KEY (`classId`) REFERENCES `clubclass`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `classenrollment` ADD CONSTRAINT `ClassEnrollment_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `classenrollment` ADD CONSTRAINT `ClassEnrollment_planId_fkey` FOREIGN KEY (`planId`) REFERENCES `classplan`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- Enable classes feature on existing plans by default
INSERT IGNORE INTO `planfeature` (`id`, `planId`, `key`, `enabled`, `createdAt`, `updatedAt`)
SELECT UUID(), `id`, 'classes', true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3) FROM `plan`;
