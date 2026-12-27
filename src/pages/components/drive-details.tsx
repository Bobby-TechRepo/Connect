import type { Component } from "solid-js";
import type { Drive } from "../../common";
import Icon from "./icon";
import DriveUsage, { driveIcons } from "./drive-usage";
import { formatBytes, formatDriveType } from "../../utils/util";

const DriveDetails: Component<{ drive: Drive }> = (props) =>{
    const used = () => props.drive.total - props.drive.free;

    return (
        <section class="drive-details" aria-label="Drive details">
            <span class="state-icon"><Icon name={driveIcons[props.drive.type]} size={24} /></span>
            <DriveUsage drive={props.drive} />
            <dl>
                <div><dt>Used</dt><dd>{formatBytes(used())} ({Math.round(used() / props.drive.total * 100)}%)</dd></div>
                <div><dt>Type</dt><dd>{formatDriveType(props.drive.type)}</dd></div>
                <div><dt>File system</dt><dd>{props.drive.fileSystem || "Unknown"}</dd></div>
            </dl>
        </section>
    );
}

export default DriveDetails;
